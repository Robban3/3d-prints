import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import express from 'express';
import { api } from '../src/routes.ts';

test('stores explicit withdrawal before email, produces durable receipt, and safely repeats a submission', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'formlabb-withdrawal-'));
  delete process.env.SMTP_HOST;
  delete process.env.STATE_BUCKET;
  process.env.WITHDRAWAL_STORE = join(temp, 'receipts');
  process.env.MAIL_OUTBOX = join(temp, 'mail');
  process.env.ADMIN_EMAIL = 'verkstad@example.test';

  const app = express();
  app.use(express.json());
  app.use('/api', api);
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const url = `http://127.0.0.1:${address.port}/api/withdrawals`;
    const id: string = randomUUID();
    const data = { id, confirm: true, name: 'Testkund', email: 'kund@example.test',
      orderReference: 'S2026-DEMO', scope: '1 × Coil kabelhållare' };
    const post = (body: typeof data) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal((await post({ ...data, confirm: false })).status, 400);
    assert.equal((await post({ ...data, email: 'x@example.test, y@example.test' })).status, 400);
    assert.equal((await post({ ...data, id: '../path' })).status, 400);
    await assert.rejects(readdir(process.env.WITHDRAWAL_STORE), { code: 'ENOENT' });

    const response = await post(data);
    assert.equal(response.status, 201);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    const evidence = await response.json() as { id: string; receivedAt: string; emailed: boolean; receipt: string };
    assert.equal(evidence.id, id);
    assert.equal(evidence.emailed, false);
    assert.ok(Number.isFinite(Date.parse(evidence.receivedAt)));
    assert.match(evidence.receipt, /Mottaget:.+svensk tid/);
    assert.match(evidence.receipt, /1 × Coil kabelhållare/);
    assert.doesNotMatch(evidence.receipt, /rvdv1122|verkstad@example\.test/);
    const saved = JSON.parse(await readFile(join(process.env.WITHDRAWAL_STORE, id + '.json'), 'utf8'));
    assert.equal(saved.receivedAt, evidence.receivedAt);

    const files = await readdir(process.env.MAIL_OUTBOX);
    assert.equal(files.length, 2);
    const customer = await readFile(join(process.env.MAIL_OUTBOX, files.find(file => file.endsWith('-kund@example.test.eml'))!), 'utf8');
    assert.match(customer, /Mottagningsbevis/);
    assert.doesNotMatch(customer, /Cc:|rvdv1122/);
    const internal = await readFile(join(process.env.MAIL_OUTBOX, files.find(file => file.endsWith('-verkstad@example.test.eml'))!), 'utf8');
    assert.match(internal, /Cc: rvdv1122@gmail\.com/);

    const again = await post(data);
    assert.equal(again.status, 200);
    assert.deepEqual(await again.json(), evidence);
    assert.deepEqual(await readdir(process.env.MAIL_OUTBOX), files);
    assert.equal((await post({ ...data, name: 'Ändrat namn' })).status, 409);
  } finally {
    server.close();
    await rm(temp, { recursive: true, force: true });
  }
});
