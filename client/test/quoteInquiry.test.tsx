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
  await user.type(screen.getByLabelText('Namn *'), 'Anna Andersson');
  await user.type(screen.getByLabelText('E-post *'), 'kund@example.test');
  await user.type(screen.getByLabelText('Vad vill du ha hjälp med? *'), 'Jag behöver printa två delar.');
  await user.type(screen.getByLabelText('Höjd (mm) *'), '150');
  await user.type(screen.getByLabelText('Bredd (mm) *'), '120');
  await user.type(screen.getByLabelText('Djup (mm) *'), '12.5');
  await user.click(screen.getByRole('button', { name: 'Skicka förfrågan' }));
  expect(await screen.findByText('Vi återkommer till din e-postadress. Ingen beställning har lagts.')).toBeInTheDocument();
  expect(Array.from(vi.mocked(sendQuoteInquiry).mock.calls[0]![0].entries())).toEqual([
    ['name', 'Anna Andersson'], ['email', 'kund@example.test'], ['description', 'Jag behöver printa två delar.'],
    ['height', '150'], ['width', '120'], ['depth', '12.5'],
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
  await user.type(screen.getByLabelText('Namn *'), 'Anna Andersson');
  await user.type(screen.getByLabelText('E-post *'), 'kund@example.test');
  await user.type(screen.getByLabelText('Vad vill du ha hjälp med? *'), 'Jag vill modellera delen från bilder.');
  const front = new File(['bild'], 'front.png', { type: 'image/png' });
  const right = new File(['bild'], 'right.jpg', { type: 'image/jpeg' });
  await user.upload(screen.getByLabelText('Framifrån'), front);
  await user.upload(screen.getByLabelText('Höger'), right);
  await user.type(screen.getByLabelText('Höjd (mm) *'), '150');
  await user.type(screen.getByLabelText('Bredd (mm) *'), '120');
  await user.type(screen.getByLabelText('Djup (mm) *'), '12.5');
  await user.click(screen.getByRole('button', { name: 'Skicka förfrågan' }));
  expect(await screen.findByText('Vi återkommer till din e-postadress. Ingen beställning har lagts.')).toBeInTheDocument();
  const data = vi.mocked(sendQuoteInquiry).mock.lastCall![0];
  expect((data.get('photoFront') as File).name).toBe('front.png');
  expect((data.get('photoRight') as File).name).toBe('right.jpg');
  expect(data.has('photoBack')).toBe(false);
  expect(data.has('photoLeft')).toBe(false);
  expect(data.has('model')).toBe(false);
});

it('kräver positiva värden för höjd, bredd och djup innan formuläret kan skickas', async () => {
  vi.mocked(sendQuoteInquiry).mockClear();
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/egen-print?offert=1']}><CustomOrderPage /></MemoryRouter>);
  await user.type(screen.getByLabelText('Namn *'), 'Anna Andersson');
  await user.type(screen.getByLabelText('E-post *'), 'kund@example.test');
  await user.type(screen.getByLabelText('Vad vill du ha hjälp med? *'), 'Jag behöver en reservdel.');
  const height = screen.getByRole('spinbutton', { name: 'Höjd (mm)' });
  const width = screen.getByRole('spinbutton', { name: 'Bredd (mm)' });
  const depth = screen.getByRole('spinbutton', { name: 'Djup (mm)' });
  for (const input of [height, width, depth]) {
    expect(input).toBeRequired();
    expect(input).toBeInvalid();
  }
  await user.type(height, '150');
  await user.type(width, '120');
  await user.click(screen.getByRole('button', { name: 'Skicka förfrågan' }));
  expect(sendQuoteInquiry).not.toHaveBeenCalled();
  await user.type(depth, '0');
  expect(depth).toBeInvalid();
  await user.click(screen.getByRole('button', { name: 'Skicka förfrågan' }));
  expect(sendQuoteInquiry).not.toHaveBeenCalled();
  await user.clear(depth);
  await user.type(depth, '12.5');
  expect(depth).toBeValid();
  await user.click(screen.getByRole('button', { name: 'Skicka förfrågan' }));
  expect(await screen.findByText('Vi återkommer till din e-postadress. Ingen beställning har lagts.')).toBeInTheDocument();
  expect(sendQuoteInquiry).toHaveBeenCalledTimes(1);
});

it('kräver kundens namn före inskick', async () => {
  vi.mocked(sendQuoteInquiry).mockClear();
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/egen-print?offert=1']}><CustomOrderPage /></MemoryRouter>);
  const name = screen.getByLabelText('Namn *');
  expect(name).toBeRequired();
  expect(name).toBeInvalid();
  await user.type(screen.getByLabelText('E-post *'), 'kund@example.test');
  await user.type(screen.getByLabelText('Vad vill du ha hjälp med? *'), 'Jag behöver en reservdel.');
  await user.type(screen.getByLabelText('Höjd (mm) *'), '150');
  await user.type(screen.getByLabelText('Bredd (mm) *'), '120');
  await user.type(screen.getByLabelText('Djup (mm) *'), '12.5');
  await user.click(screen.getByRole('button', { name: 'Skicka förfrågan' }));
  expect(sendQuoteInquiry).not.toHaveBeenCalled();
  await user.type(name, 'Anna Andersson');
  await user.click(screen.getByRole('button', { name: 'Skicka förfrågan' }));
  expect(await screen.findByText('Vi återkommer till din e-postadress. Ingen beställning har lagts.')).toBeInTheDocument();
  expect(vi.mocked(sendQuoteInquiry).mock.lastCall![0].get('name')).toBe('Anna Andersson');
});

it('visar stjärna och Obligatoriskt under exakt de sex obligatoriska offertfälten', () => {
  render(<MemoryRouter initialEntries={['/egen-print?offert=1']}><CustomOrderPage /></MemoryRouter>);
  const names = ['Namn', 'E-post', 'Vad vill du ha hjälp med?', 'Höjd (mm)', 'Bredd (mm)', 'Djup (mm)'];
  expect(screen.getAllByText('Obligatoriskt')).toHaveLength(names.length);
  for (const name of names) {
    const field = screen.getByLabelText(name + ' *');
    expect(field).toBeRequired();
    expect(field).toHaveAccessibleName(name);
    expect(field).toHaveAccessibleDescription('Obligatoriskt');
    expect(field.nextElementSibling).toHaveTextContent('Obligatoriskt');
    expect(field.previousElementSibling?.querySelector('[aria-hidden="true"]')).toHaveTextContent('*');
  }
  for (const name of ['3D-fil (valfritt)', 'Framifrån', 'Bakifrån', 'Vänster', 'Höger']) {
    const field = screen.getByLabelText(name);
    expect(field).not.toBeRequired();
    expect(field).not.toHaveAccessibleDescription('Obligatoriskt');
  }
});
