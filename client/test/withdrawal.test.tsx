import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import { WithdrawalPage } from '../src/pages/WithdrawalPage';
import { Footer } from '../src/components/Footer';

afterEach(() => vi.unstubAllGlobals());

test('Ångra köp is discoverable and only sends on explicit confirmation', async () => {
  const request = vi.fn(async () => new Response(JSON.stringify({
    id: 'TEST', receivedAt: '2026-12-08T09:00:00Z', emailed: false, receipt: 'Mottaget 10:00',
  }), { status: 201 }));
  vi.stubGlobal('fetch', request);
  const user = userEvent.setup();
  render(<MemoryRouter><WithdrawalPage /><Footer /></MemoryRouter>);
  expect(screen.getByRole('link', { name: /^Ångra köp$/ })).toHaveAttribute('href', '/angra-kop');
  await user.type(screen.getByLabelText('Namn', { exact: true }), 'Testkund');
  await user.type(screen.getByLabelText('Ordernummer eller annan orderreferens'), 'S2026-DEMO');
  await user.type(screen.getByLabelText('E-post för mottagningsbevis'), 'kund@example.test');
  await user.selectOptions(screen.getByLabelText('Vad vill du ångra?'), 'part');
  await user.type(screen.getByLabelText('Vilka varor och antal?'), '1 × Coil');
  await user.click(screen.getByRole('button', { name: 'Granska uppgifterna' }));
  expect(request).not.toHaveBeenCalled();
  expect(screen.getByRole('heading', { name: 'Bekräfta att du vill ångra köpet' })).toBeVisible();
  expect(screen.getByText('kund@example.test')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Bekräfta och skicka ångermeddelande' }));
  expect(await screen.findByRole('heading', { name: 'Vi har tagit emot ditt ångermeddelande' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Spara mottagningsbevis' })).toBeVisible();
  expect(request).toHaveBeenCalledTimes(1);
  const sent = (request.mock.calls as unknown as [string, RequestInit][])[0]!;
  expect(sent[0]).toBe('/api/withdrawals');
  expect(JSON.parse(sent[1].body as string)).toMatchObject({ scope: '1 × Coil', confirm: true });
});
