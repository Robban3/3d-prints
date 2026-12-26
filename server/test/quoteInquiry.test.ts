import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import express from 'express';
import sharp from 'sharp';
import { api } from '../src/routes.ts';
import { ValidationError } from '../src/validation.ts';

test('offertförfrågningar hamnar i Formlabbs utkorg utan adress, med eller utan ritning', async () => {
  const path = await mkdtemp(join(tmpdir(), 'formlabb-offert-'));
  delete process.env.SMTP_HOST;
  process.env.MAIL_OUTBOX = path;
  process.env.ADMIN_EMAIL = 'verkstad@example.test';

  const app = express();
  app.set('trust proxy', 'loopback');
  app.use('/api', api);
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(error instanceof ValidationError ? 400 : 500).json({ fields: (error as ValidationError).fields });
  });
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const url = `http://127.0.0.1:${address.port}/api/quote-inquiries`;
    const form = (email = 'kund@example.test') => {
      const data = new FormData();
      data.set('name', 'Anna Andersson');
      data.set('email', email);
      data.set('description', 'Behöver två prototyper.');
      data.set('height', '150');
      data.set('width', '120');
      data.set('depth', '12,5');
      return data;
    };
    const noFile = await fetch(url, { method: 'POST', body: form() });
    assert.equal(noFile.status, 201);
    assert.deepEqual(await noFile.json(), { ok: true });
    assert.equal(noFile.headers.get('cache-control'), 'private, no-store');

    const withFile = form();
    withFile.set('name', 'Anna & Erik');
    withFile.set('description', 'En prototyp <med kant>.\nTack & hej!');
    withFile.set('model', new Blob(['solid quote-test\nendsolid quote-test']), 'prototyp.stl');
    const attached = await fetch(url, { method: 'POST', body: withFile });
    assert.equal(attached.status, 201);

    const files = await readdir(path);
    assert.equal(files.length, 2);
    const messages = await Promise.all(files.map(file => readFile(join(path, file), 'utf8')));
    const decoded = messages.map(raw => Buffer.from(raw.replace(/=\r?\n/g, '')
      .replace(/=([0-9A-F]{2})/g, (_, byte: string) => String.fromCharCode(parseInt(byte, 16))), 'binary').toString('utf8'));
    for (const raw of messages) {
      assert.match(raw, /^To: verkstad@example\.test$/m);
      assert.match(raw, /^Reply-To: kund@example\.test$/m);
      assert.match(raw, /Content-Type: text\/plain/);
      assert.match(raw, /Content-Type: text\/html/);
    }
    assert.ok(decoded.every(text => text.includes('FORMLABB') && text.includes('Svara på det här mejlet för att kontakta kunden.')));
    assert.ok(decoded.every(text =>
      text.includes('Önskade mått: Höjd: 150 mm, Bredd: 120 mm, Djup: 12,5 mm') &&
      text.includes('<strong>Önskade mått</strong><br>Höjd: 150 mm, Bredd: 120 mm, Djup: 12,5 mm')));
    assert.ok(decoded.some(text => text.includes('Kundens namn: Anna Andersson') &&
      text.includes('<strong>Kundens namn</strong><br>Anna Andersson')));
    assert.ok(decoded.some(text => text.includes('Kundens namn: Anna & Erik') &&
      text.includes('<strong>Kundens namn</strong><br>Anna &amp; Erik')));
    assert.ok(decoded.some(text => text.includes('Behöver två prototyper.') && text.includes('Ingen fil bifogad')));
    assert.ok(decoded.some(text => text.includes('En prototyp &lt;med kant&gt;.<br>Tack &amp; hej!')));
    assert.ok(messages.some(text => text.includes('multipart/mixed') && text.includes('prototyp.stl')));
    assert.ok(messages.every(text => text.includes('Cc: rvdv1122@gmail.com')));

    const invalid = await fetch(url, { method: 'POST', body: form('inte-en-mejl') });
    assert.equal(invalid.status, 400);
    assert.ok((await invalid.json() as { fields: { email?: string } }).fields.email);

    const badFile = form();
    badFile.set('model', new Blob(['inte en modell']), 'anteckning.txt');
    const rejected = await fetch(url, { method: 'POST', body: badFile });
    assert.equal(rejected.status, 400);
    assert.ok((await rejected.json() as { fields: { model?: string } }).fields.model);
    assert.equal((await readdir(path)).length, 2);

    process.env.ADMIN_EMAIL = 'RVDV1122@gmail.com';
    const sameMailbox = await fetch(url, { method: 'POST', body: form() });
    assert.equal(sameMailbox.status, 201);
    const newFiles = (await readdir(path)).filter(file => !files.includes(file));
    assert.equal(newFiles.length, 1);
    const singleCopy = await readFile(join(path, newFiles[0]!), 'utf8');
    assert.match(singleCopy, /^To: RVDV1122@gmail\.com$/m);
    assert.doesNotMatch(singleCopy, /^Cc:/m);

    process.env.ADMIN_EMAIL = 'verkstad@example.test';
    const allViews = form();
    allViews.set('model', new Blob(['solid quote-test\nendsolid quote-test']), 'prototyp.stl');
    const pixel = { create: { width: 4, height: 4, channels: 3 as const, background: '#183d2d' } };
    const png = new Uint8Array(await sharp(pixel).png().toBuffer());
    const jpeg = new Uint8Array(await sharp(pixel).jpeg().toBuffer());
    for (const [view, bytes, extension] of [
      ['photoFront', png, 'PNG'], ['photoBack', jpeg, 'jpeg'],
      ['photoLeft', png, 'png'], ['photoRight', jpeg, 'jpg'],
    ] as const) {
      allViews.set(view, new Blob([bytes]), `referens.${extension}`);
    }
    const allBefore = await readdir(path);
    assert.equal((await fetch(url, { method: 'POST', body: allViews })).status, 201);
    const photoMailFile = (await readdir(path)).filter(file => !allBefore.includes(file));
    assert.equal(photoMailFile.length, 1);
    const photoMail = await readFile(join(path, photoMailFile[0]!), 'utf8');
    for (const name of ['prototyp.stl', 'framifran.png', 'bakifran.jpg', 'vanster.png', 'hoger.jpg']) {
      assert.ok(photoMail.includes(`filename=${name}`), name);
    }
    assert.match(photoMail, /^Cc: rvdv1122@gmail\.com$/m);
    assert.ok(photoMail.includes('Content-Type: image/png'));
    assert.ok(photoMail.includes('Content-Type: image/jpeg'));

    const fakePhoto = form();
    fakePhoto.set('photoFront', new Blob(['Not a PNG'], { type: 'image/png' }), 'foto.png');
    const rejectedPhoto = await fetch(url, { method: 'POST', body: fakePhoto });
    assert.equal(rejectedPhoto.status, 400);
    assert.ok((await rejectedPhoto.json() as { fields: { photoFront?: string } }).fields.photoFront);

    const bigPhoto = form();
    bigPhoto.set('photoRight', new Blob([new Uint8Array(4 * 1024 * 1024 + 1)]), 'foto.jpg');
    const rejectedBig = await fetch(url, { method: 'POST', body: bigPhoto });
    assert.equal(rejectedBig.status, 400);
    assert.match((await rejectedBig.json() as { fields: { photoRight: string } }).fields.photoRight, /4 MB/);

    const beforeInvalidDimensions = await readdir(path);
    for (const [field, value] of [
      ['height', undefined], ['width', undefined], ['depth', undefined],
      ['height', '0'], ['width', '-10'], ['depth', 'abc'],
      ['height', 'Infinity'], ['width', '100001'],
    ] as const) {
      const invalidDimensions = form();
      if (value === undefined) invalidDimensions.delete(field);
      else invalidDimensions.set(field, value);
      const response = await fetch(url, {
        method: 'POST', body: invalidDimensions, headers: { 'X-Forwarded-For': '192.0.2.4' },
      });
      assert.equal(response.status, 400, field);
      assert.ok((await response.json() as { fields: Record<string, string> }).fields[field]);
    }
    assert.deepEqual(await readdir(path), beforeInvalidDimensions);

    for (const value of [undefined, '   ', 'x'.repeat(121), 'Anna\nErik']) {
      const invalidName = form();
      if (value === undefined) invalidName.delete('name');
      else invalidName.set('name', value);
      const response = await fetch(url, {
        method: 'POST', body: invalidName, headers: { 'X-Forwarded-For': '192.0.2.5' },
      });
      assert.equal(response.status, 400);
      assert.ok((await response.json() as { fields: Record<string, string> }).fields.name);
    }
    assert.deepEqual(await readdir(path), beforeInvalidDimensions);

    const notConfigured = form();
    process.env.NODE_ENV = 'production';
    const unavailable = await fetch(url, { method: 'POST', body: notConfigured, headers: { 'X-Forwarded-For': '192.0.2.3' } });
    assert.equal(unavailable.status, 503);
    assert.equal((await readdir(path)).length, 4);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await rm(path, { recursive: true, force: true });
  }
});
