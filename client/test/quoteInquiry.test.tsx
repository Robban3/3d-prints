import { expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { CustomOrderPage } from '../src/pages/CustomOrderPage';
import { ProductCard } from '../src/components/ProductCard';
import { CartProvider } from '../src/lib/cart';
import type { Product } from '../src/types';
import { productInquiryPathFor } from '../src/lib/productAvailability';
import { fetchProduct, sendQuoteInquiry } from '../src/lib/api';

vi.mock('../src/lib/api', async importOriginal => ({
  ...await importOriginal<typeof import('../src/lib/api')>(),
  fetchConfig: vi.fn().mockResolvedValue(null),
  fetchProduct: vi.fn().mockRejectedValue(new Error('Produkten finns inte')),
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

const quoteProduct: Product = {
  id: 'p-100', slug: 'dodeskallen', name: 'Dödskallen – hörlursställ',
  tagline: 'Med LED', description: 'Specialbeställning.',
  category: 'specialbestallningar', price: 1900, material: 'pla',
  finish: 'Matt', printTimeHours: 0,
  dimensions: { width: 130, depth: 110, height: 182.5 },
  weightGrams: 0, colors: [], highlights: [], stock: 0, rating: 0,
  reviewCount: 0, featured: false, art: { shape: 'planter', tone: 'benvit' },
  specificationsPending: true,
};

it('följer produktkortets offertlänk och skickar produktnamnet samt kända mått', async () => {
  vi.mocked(sendQuoteInquiry).mockClear();
  vi.mocked(fetchProduct).mockResolvedValueOnce({ product: quoteProduct, related: [] });
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/produkter']}>
    <CartProvider><Routes>
      <Route path="/produkter" element={<ProductCard product={quoteProduct} />} />
      <Route path="/egen-print" element={<CustomOrderPage />} />
    </Routes></CartProvider>
  </MemoryRouter>);
  await user.click(screen.getByRole('link', { name: 'Begär offert för Dödskallen – hörlursställ' }));
  expect(await screen.findByText(quoteProduct.name, { exact: true })).toBeVisible();
  expect(fetchProduct).toHaveBeenLastCalledWith('dodeskallen');
  expect(screen.getByLabelText('Vad vill du ha hjälp med? *')).toHaveValue('Produkt: ' + quoteProduct.name + '\n');
  expect(screen.getByLabelText('Höjd (mm) *')).toHaveValue(182.5);
  expect(screen.getByLabelText('Bredd (mm) *')).toHaveValue(130);
  expect(screen.getByLabelText('Djup (mm) *')).toHaveValue(110);
  await user.type(screen.getByLabelText('Namn *'), 'Anna Andersson');
  await user.type(screen.getByLabelText('E-post *'), 'kund@example.test');
  await user.click(screen.getByRole('button', { name: 'Skicka förfrågan' }));
  expect(await screen.findByText('Vi återkommer till din e-postadress. Ingen beställning har lagts.')).toBeInTheDocument();
  const data = vi.mocked(sendQuoteInquiry).mock.lastCall![0];
  expect(String(data.get('description'))).toContain(quoteProduct.name);
  expect(data.get('height')).toBe('182.5');
  expect(data.get('width')).toBe('130');
  expect(data.get('depth')).toBe('110');
});

it('lämnar okända och uppskattade mått tomma', async () => {
  vi.mocked(fetchProduct).mockResolvedValueOnce({
    product: { ...quoteProduct, dimensions: { width: 0, depth: 0, height: 150 } }, related: [],
  });
  const partial = render(<MemoryRouter initialEntries={[productInquiryPathFor(quoteProduct)]}><CustomOrderPage /></MemoryRouter>);
  expect(await screen.findByText(quoteProduct.name, { exact: true })).toBeVisible();
  expect(screen.getByLabelText('Höjd (mm) *')).toHaveValue(150);
  expect(screen.getByLabelText('Bredd (mm) *')).toHaveValue(null);
  expect(screen.getByLabelText('Djup (mm) *')).toHaveValue(null);
  partial.unmount();

  vi.mocked(fetchProduct).mockResolvedValueOnce({
    product: { ...quoteProduct, dimensionsEstimated: true }, related: [],
  });
  render(<MemoryRouter initialEntries={[productInquiryPathFor(quoteProduct)]}><CustomOrderPage /></MemoryRouter>);
  expect(await screen.findByText(quoteProduct.name, { exact: true })).toBeVisible();
  for (const label of ['Höjd (mm) *', 'Bredd (mm) *', 'Djup (mm) *']) {
    expect(screen.getByLabelText(label)).toHaveValue(null);
    expect(screen.getByLabelText(label)).toBeRequired();
  }
});

it('använder verifierade mått för vald storlek i offertlänken', async () => {
  const product = { ...quoteProduct, sizes: [{ id: 'stor', name: 'Stor', priceDelta: 0, dimensions: { width: 200, depth: 190, height: 280 } }] };
  vi.mocked(fetchProduct).mockResolvedValueOnce({ product, related: [] });
  render(<MemoryRouter initialEntries={[productInquiryPathFor(product, 'stor')]}><CustomOrderPage /></MemoryRouter>);
  expect(await screen.findByText(quoteProduct.name, { exact: true })).toBeVisible();
  expect(screen.getByLabelText('Höjd (mm) *')).toHaveValue(280);
  expect(screen.getByLabelText('Bredd (mm) *')).toHaveValue(200);
  expect(screen.getByLabelText('Djup (mm) *')).toHaveValue(190);
});

it('bevarar ändringar medan produktuppgifterna laddas och behåller produktnamnet vid inskick', async () => {
  vi.mocked(sendQuoteInquiry).mockClear();
  let resolve!: (value: { product: Product; related: Product[] }) => void;
  vi.mocked(fetchProduct).mockImplementationOnce(() => new Promise(value => { resolve = value; }));
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={[productInquiryPathFor(quoteProduct)]}><CustomOrderPage /></MemoryRouter>);
  expect(screen.getByRole('button', { name: 'Skicka förfrågan' })).toBeDisabled();
  await user.type(screen.getByLabelText('Vad vill du ha hjälp med? *'), 'Jag vill ha en mindre variant.');
  await user.type(screen.getByLabelText('Höjd (mm) *'), '90');
  await user.type(screen.getByLabelText('Bredd (mm) *'), '70');
  await user.clear(screen.getByLabelText('Bredd (mm) *'));
  await act(async () => { resolve({ product: quoteProduct, related: [] }); });
  expect(screen.getByLabelText('Vad vill du ha hjälp med? *')).toHaveValue('Jag vill ha en mindre variant.');
  expect(screen.getByLabelText('Höjd (mm) *')).toHaveValue(90);
  expect(screen.getByLabelText('Bredd (mm) *')).toHaveValue(null);
  expect(screen.getByLabelText('Djup (mm) *')).toHaveValue(110);
  await user.type(screen.getByLabelText('Bredd (mm) *'), '70');
  await user.type(screen.getByLabelText('Namn *'), 'Anna Andersson');
  await user.type(screen.getByLabelText('E-post *'), 'kund@example.test');
  await user.click(screen.getByRole('button', { name: 'Skicka förfrågan' }));
  expect(await screen.findByText('Vi återkommer till din e-postadress. Ingen beställning har lagts.')).toBeInTheDocument();
  const data = vi.mocked(sendQuoteInquiry).mock.lastCall![0];
  expect(data.get('description')).toBe('Produkt: ' + quoteProduct.name + '\nJag vill ha en mindre variant.');
  expect(data.get('height')).toBe('90');
});

it('faller tillbaka till fri offert om produkten inte kan hämtas och litar inte på namn i URL:en', async () => {
  vi.mocked(fetchProduct).mockRejectedValueOnce(new Error('Saknas'));
  render(<MemoryRouter initialEntries={['/egen-print?offert=1&produkt=okand&namn=Påhittad']}><CustomOrderPage /></MemoryRouter>);
  expect(await screen.findByText(/Produktuppgifterna kunde inte hämtas/)).toBeVisible();
  expect(screen.getByLabelText('Vad vill du ha hjälp med? *')).toHaveValue('');
  expect(screen.getByLabelText('Höjd (mm) *')).toHaveValue(null);
  expect(screen.getByRole('button', { name: 'Skicka förfrågan' })).toBeEnabled();
});

it('förklarar att kunden väljer egen text till en personlig namnskylt och behåller produktens identitet i offerten', async () => {
  vi.mocked(fetchProduct).mockResolvedValue({
    product: { ...quoteProduct, slug: 'namnskylt-art-deco', name: 'Art Deco – namnskylt', category: 'namnbrickor-skyltar',
      price: 0, specificationsPending: true, dimensions: { width: 0, height: 0, depth: 0 } },
    related: [],
  });
  vi.mocked(sendQuoteInquiry).mockClear();
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/egen-print?offert=1&produkt=namnskylt-art-deco']}><CustomOrderPage /></MemoryRouter>);
  expect(await screen.findByText(/Skriv önskat namn eller annan text i beskrivningen nedan/)).toBeVisible();
  expect(await screen.findByText('Art Deco – namnskylt')).toBeVisible();
  const description = screen.getByLabelText('Vad vill du ha hjälp med? *');
  expect(description).toHaveAccessibleDescription(/Skriv önskat namn/);
  await user.type(screen.getByLabelText('Namn *'), 'Anna Test');
  await user.type(screen.getByLabelText('E-post *'), 'kund@example.test');
  await user.type(description, 'Önskat namn: Åsa');
  await user.type(screen.getByLabelText('Höjd (mm) *'), '60');
  await user.type(screen.getByLabelText('Bredd (mm) *'), '100');
  await user.type(screen.getByLabelText('Djup (mm) *'), '15');
  await user.click(screen.getByRole('button', { name: 'Skicka förfrågan' }));
  expect(await screen.findByText('Vi återkommer till din e-postadress. Ingen beställning har lagts.')).toBeInTheDocument();
  const sent = vi.mocked(sendQuoteInquiry).mock.lastCall![0];
  expect(sent.get('description')).toContain('Art Deco – namnskylt');
  expect(sent.get('description')).toContain('Önskat namn: Åsa');
});
