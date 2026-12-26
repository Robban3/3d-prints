import { strict as assert } from 'node:assert';
import { it } from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import express from 'express';
import type { Order } from '../src/types.ts';

it('fraud-notifieringar kan inte göra en sandboxbetalning skarpt auktoriserad', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'formlabb-payment-webhook-'));
  process.env.ORDER_STORE = join(directory, 'orders.json');
  process.env.STATE_BUCKET = '';
  process.env.KLARNA_NOTIFICATION_SECRET = 'test-secret-not-a-real-credential';
  const { api } = await import('../src/routes.ts');
  const { saveOrder, findOrder } = await import('../src/store.ts');
  const order: Order = {
    id: 'TEST-SANDBOX', type: 'shop', createdAt: '2026-12-01T10:00:00Z', status: 'mottagen', history: [],
    customer: { name: 'Testperson', email: 'test@example.invalid', address: 'Exempelgatan 1', postalCode: '12345', city: 'Teststad' },
    lines: [], subtotal: 100, shipping: 59, total: 159,
    payment: { provider: 'klarna', reference: 'sandbox-reference', status: 'avvaktar', test: true, sandbox: true },
  };
  const app = express(); app.use(express.json()); app.use('/api', api);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/payments/klarna/notification?token=${process.env.KLARNA_NOTIFICATION_SECRET}`;
  try {
    await saveOrder(order);
    await saveOrder({ ...order, id: 'TEST-PRODUCTION', payment: { provider: 'klarna', reference: 'production-reference', status: 'avvaktar', test: false } });
    for (const [orderId, reference, expected] of [['TEST-SANDBOX', 'sandbox-reference', 'avvaktar'], ['TEST-PRODUCTION', 'production-reference', 'auktoriserad']] as const) {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ order_id: reference, event_type: 'FRAUD_RISK_ACCEPTED' }) });
      assert.equal(response.status, 200);
      assert.equal((await findOrder(orderId))?.payment?.status, expected);
    }
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
    delete process.env.KLARNA_NOTIFICATION_SECRET;
    await rm(directory, { recursive: true, force: true });
  }
});
