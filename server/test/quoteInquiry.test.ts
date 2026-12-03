import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import express from 'express';
import { api } from '../src/routes.ts';
import { ValidationError } from '../src/validation.ts';

test('offertförfrågningar hamnar i Formlabbs utkorg utan adress, med eller utan ritning', async () => {
  const path = await mkdtemp(join(tmpdir(), 'formlabb-offert-'));
  delete process.env.SMTP_HOST;
  process.env.MAIL_OUTBOX = path;
  process.env.ADMIN_EMAIL = 'verkstad@example.test';

  const app = express();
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
      data.set('email', email);
      data.set('description', 'Behöver två prototyper.');
      return data;
    };
    const noFile = await fetch(url, { method: 'POST', body: form() });
    assert.equal(noFile.status, 201);
    assert.deepEqual(await noFile.json(), { ok: true });
    assert.equal(noFile.headers.get('cache-control'), 'private, no-store');

    const withFile = form();
    withFile.set('model', new Blob(['solid quote-test\nendsolid quote-test']), 'prototyp.stl');
    const attached = await fetch(url, { method: 'POST', body: withFile });
    assert.equal(attached.status, 201);

    const files = await readdir(path);
    assert.equal(files.length, 2);
    const messages = await Promise.all(files.map(file => readFile(join(path, file), 'utf8')));
    assert.ok(messages.some(text => text.includes('To: verkstad@example.test') && text.includes('Reply-To: kund@example.test') && text.includes('Behöver två prototyper.')));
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

    const notConfigured = form();
    process.env.NODE_ENV = 'production';
    const unavailable = await fetch(url, { method: 'POST', body: notConfigured });
    assert.equal(unavailable.status, 503);
    assert.equal((await readdir(path)).length, 3);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await rm(path, { recursive: true, force: true });
  }
});
