import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { KlarnaPayment } from '../src/components/KlarnaPayment';
import { OrderSummary } from '../src/components/OrderSummary';
import { TrustBar } from '../src/components/TrustBar';
import { fetchConfig } from '../src/lib/api';
import { loadKlarna } from '../src/lib/klarna';
import type { ShopConfig, ShopOrder, PaymentSession } from '../src/types';

vi.mock('../src/lib/api', async (original) => ({ ...await original<typeof import('../src/lib/api')>(), fetchConfig: vi.fn() }));
vi.mock('../src/lib/klarna', () => ({ loadKlarna: vi.fn() }));
const session: PaymentSession = { clientToken: 'token', paymentMethodCategories: [{ identifier: 'pay_later', name: 'Faktura' }], test: true };
const order: ShopOrder = {
  id: 'TEST', type: 'shop', createdAt: '2026-12-01T10:00:00Z', status: 'mottagen', history: [],
  customer: { name: 'Anna', email: 'anna@example.test', address: 'Exempelgatan 1', postalCode: '12345', city: 'Stockholm' },
  lines: [], subtotal: 100, shipping: 59, total: 159,
  payment: { provider: 'klarna', test: true, status: 'avvaktar' },
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(loadKlarna).mockResolvedValue({
    init: vi.fn(), load: vi.fn(), authorize: vi.fn(),
  });
});

describe('publik betalningsinformation', () => {
  it('marknadsför inte Klarna innan skarp betalning bekräftats', async () => {
    vi.mocked(fetchConfig).mockResolvedValue({ payment: { provider: 'klarna', live: false } } as ShopConfig);
    render(<TrustBar />);
    expect(screen.queryByText(/Klarna/)).not.toBeInTheDocument();
    expect(await screen.findByText('Betalning efter bekräftelse')).toBeVisible();
  });
  it('visar betalningsmärket när produktionen är bekräftad', async () => {
    vi.mocked(fetchConfig).mockResolvedValue({ payment: { provider: 'klarna', live: true } } as ShopConfig);
    render(<TrustBar />);
    expect(await screen.findByText('Säker betalning med Klarna')).toBeVisible();
  });
  it('lovar inte en betalmetod när konfigurationen inte kunde hämtas', async () => {
    vi.mocked(fetchConfig).mockRejectedValue(new Error('offline'));
    render(<TrustBar />);
    await waitFor(() => expect(fetchConfig).toHaveBeenCalled());
    expect(screen.getByText('Tydliga betalningsuppgifter')).toBeVisible();
    expect(screen.queryByText(/Klarna/)).not.toBeInTheDocument();
  });
  it('visar manuell betalning utan testläge/nycklar och laddar inte widgeten', () => {
    render(<KlarnaPayment session={session} loading={false} error={null} />);
    expect(screen.getByText(/Ingen betalning genomförs i kassan/)).toBeVisible();
    expect(screen.queryByText(/Klarna|Testläge|nycklar/)).not.toBeInTheDocument();
    expect(loadKlarna).not.toHaveBeenCalled();
  });
  it('behåller widgeten för skarp betalning men märker sandbox uttryckligt', async () => {
    const { rerender } = render(<KlarnaPayment session={{ ...session, test: false }} loading={false} error={null} />);
    expect(screen.getByText(/Betalningen hanteras av Klarna/)).toBeVisible();
    await waitFor(() => expect(loadKlarna).toHaveBeenCalled());
    rerender(<KlarnaPayment session={{ ...session, test: false, sandbox: true }} loading={false} error={null} />);
    expect(screen.getByText(/Testbetalning/)).toBeVisible();
    expect(screen.queryByText(/Betalningen hanteras av Klarna/)).not.toBeInTheDocument();
  });
  it('visar att inget är betalt på orderbekräftelse och orderspårning', () => {
    const { rerender } = render(<OrderSummary order={order} />);
    expect(screen.getByText(/Ingen betalning har genomförts i kassan/)).toBeVisible();
    expect(screen.queryByText(/Klarna|testläge|nycklar/)).not.toBeInTheDocument();
    rerender(<OrderSummary order={{ ...order, payment: { ...order.payment!, sandbox: true } }} />);
    expect(screen.getByText(/Testbetalning – ingen riktig betalning/)).toBeVisible();
  });
});
