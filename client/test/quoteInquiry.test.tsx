import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { CustomOrderPage } from '../src/pages/CustomOrderPage';
import { sendQuoteInquiry } from '../src/lib/api';

vi.mock('../src/lib/api', async importOriginal => ({
  ...await importOriginal<typeof import('../src/lib/api')>(),
  fetchConfig: vi.fn().mockResolvedValue(null),
  sendQuoteInquiry: vi.fn().mockResolvedValue({ ok: true }),
}));

it('går från beställningssidan till det korta offertformuläret och skickar utan fil eller adress', async () => {
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/egen-print']}><CustomOrderPage /></MemoryRouter>);
  expect(screen.getByRole('button', { name: 'Skicka beställning' })).toBeInTheDocument();
  await user.click(screen.getByRole('link', { name: 'Få prisförslag' }));
  expect(screen.queryByLabelText('Gatuadress')).not.toBeInTheDocument();
  await user.type(screen.getByLabelText('E-post'), 'kund@example.test');
  await user.type(screen.getByLabelText('Vad vill du ha hjälp med?'), 'Jag behöver printa två delar.');
  await user.click(screen.getByRole('button', { name: 'Skicka förfrågan' }));
  expect(await screen.findByText('Vi återkommer till din e-postadress. Ingen beställning har lagts.')).toBeInTheDocument();
  expect(Array.from(vi.mocked(sendQuoteInquiry).mock.calls[0]![0].entries())).toEqual([
    ['email', 'kund@example.test'], ['description', 'Jag behöver printa två delar.'],
  ]);
  await user.click(screen.getByRole('link', { name: 'Till det vanliga beställningsformuläret' }));
  expect(screen.getByLabelText('Gatuadress')).toBeInTheDocument();
});

it('skickar valda referensbilder i separata fält och låter övriga vinklar vara frivilliga', async () => {
  vi.mocked(sendQuoteInquiry).mockClear();
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/egen-print?offert=1']}><CustomOrderPage /></MemoryRouter>);
  expect(screen.getByRole('group', { name: 'Referensbilder (valfritt)' })).toBeInTheDocument();
  expect(screen.getByLabelText('Bakifrån')).toBeInTheDocument();
  expect(screen.getByLabelText('Vänster')).toBeInTheDocument();
  await user.type(screen.getByLabelText('E-post'), 'kund@example.test');
  await user.type(screen.getByLabelText('Vad vill du ha hjälp med?'), 'Jag vill modellera delen från bilder.');
  const front = new File(['bild'], 'front.png', { type: 'image/png' });
  const right = new File(['bild'], 'right.jpg', { type: 'image/jpeg' });
  await user.upload(screen.getByLabelText('Framifrån'), front);
  await user.upload(screen.getByLabelText('Höger'), right);
  await user.click(screen.getByRole('button', { name: 'Skicka förfrågan' }));
  expect(await screen.findByText('Vi återkommer till din e-postadress. Ingen beställning har lagts.')).toBeInTheDocument();
  const data = vi.mocked(sendQuoteInquiry).mock.lastCall![0];
  expect((data.get('photoFront') as File).name).toBe('front.png');
  expect((data.get('photoRight') as File).name).toBe('right.jpg');
  expect(data.has('photoBack')).toBe(false);
  expect(data.has('photoLeft')).toBe(false);
  expect(data.has('model')).toBe(false);
});
