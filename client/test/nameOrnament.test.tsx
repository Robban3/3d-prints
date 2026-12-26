import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { ProductPage } from '../src/pages/ProductPage';
import { CartProvider, useCart } from '../src/lib/cart';
import { fetchProduct } from '../src/lib/api';
import { normalizeOrnamentName, ornamentNameError, ornamentGreetingError } from '../src/lib/ornamentName';
import { ProductCard } from '../src/components/ProductCard';
import type { Product } from '../src/types';

vi.mock('../src/lib/api', () => ({ fetchProduct: vi.fn(), fetchConfig: vi.fn().mockResolvedValue({ shipping: { fee: 59, freeThreshold: 699 } }) }));
const product: Product = { id: 'ornament', slug: 'namnornament', name: 'Personligt namnornament', tagline: 'Med ditt namn', description: 'Personligt ornament.', category: 'jul', price: 149, material: 'pla', finish: 'Matt', colors: ['Benvit'], highlights: [], stock: 25, rating: 0, reviewCount: 0, featured: false, dimensions: { width: 100, depth: 5, height: 115 }, weightGrams: 20, printTimeHours: 1, art: { shape: 'gearFidget', tone: 'benvit' } };
function CartProof() { return <output data-testid="cart-items">{JSON.stringify(useCart().items)}</output>; }

it('visar namnet direkt, kräver ett namn och håller isär personliga exemplar i varukorgen', async () => {
  vi.mocked(fetchProduct).mockResolvedValue({ product, related: [] });
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/produkter/namnornament']}><CartProvider><Routes><Route path="/produkter/:slug" element={<ProductPage />} /></Routes><CartProof /></CartProvider></MemoryRouter>);
  const input = await screen.findByLabelText('Namn på ornamentet');
  await user.click(screen.getByRole('button', { name: 'Lägg i varukorg' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Skriv namnet');
  expect(JSON.parse(screen.getByTestId('cart-items').textContent!)).toHaveLength(0);
  await user.type(input, 'Åsa');
  expect(screen.getByRole('img', { name: /Förhandsvisning.*Åsa/ })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Lägg i varukorg' }));
  await user.clear(input); await user.type(input, 'Hugo');
  await user.click(screen.getByRole('button', { name: 'Lägg i varukorg' }));
  await user.click(screen.getByRole('button', { name: 'Lägg i varukorg' }));
  const items = JSON.parse(screen.getByTestId('cart-items').textContent!);
  expect(items.map((item: { personalization: string }) => item.personalization)).toEqual(['Åsa', 'Hugo']);
  expect(items.map((item: { quantity: number }) => item.quantity)).toEqual([1, 2]);
});

it('stöder svenska namn och avvisar markup, styrtecken och för lång text', () => {
  for (const name of ['Åsa', 'Éloïse', 'Anna-Lisa', "O'Connor", 'Mary Jane', 'A\u030Asa']) expect(ornamentNameError(name)).toBeNull();
  expect(normalizeOrnamentName('  A\u030Asa   Marie ')).toBe('Åsa Marie');
  for (const name of ['', ' '.repeat(8), '<script>', 'Emma\u0000', 'A'.repeat(25), '123', '🎄']) expect(ornamentNameError(name)).not.toBeNull();
});

it('förhandsvisar två egna rader på Vår första jul och sparar båda i varukorgen', async () => {
  vi.mocked(fetchProduct).mockResolvedValue({ product: { ...product, slug: 'var-forsta-jul', name: 'Vår första jul' }, related: [] });
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/produkter/var-forsta-jul']}><CartProvider><Routes><Route path="/produkter/:slug" element={<ProductPage />} /></Routes><CartProof /></CartProvider></MemoryRouter>);
  const upper = await screen.findByLabelText('Text på övre raden');
  const lower = screen.getByLabelText('Text på nedre raden');
  expect(upper).toHaveValue('Vår första'); expect(lower).toHaveValue('jul');
  await user.clear(upper); await user.type(upper, 'Emma & Hugo');
  await user.clear(lower); await user.type(lower, 'Jul 2026');
  expect(screen.getByRole('img', { name: /Förhandsvisning.*Emma & Hugo Jul 2026/ })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Lägg i varukorg' }));
  expect(JSON.parse(screen.getByTestId('cart-items').textContent!)[0].personalization).toBe('Emma & Hugo / Jul 2026');
});

it('leder till personliga val från produktkortet och validerar hälsningens båda rader', () => {
  render(<MemoryRouter><CartProvider><ProductCard product={product} /></CartProvider></MemoryRouter>);
  expect(screen.getByRole('link', { name: 'Välj personlig text till Personligt namnornament' })).toHaveAttribute('href', '/produkter/namnornament');
  expect(ornamentGreetingError('Emma & Hugo / Jul 2026')).toBeNull();
  expect(ornamentGreetingError('Å'.repeat(24) + ' / ' + 'Ö'.repeat(24))).toBeNull();
  for (const text of ['bara en rad', ' / jul', 'God jul / ', '<script> / jul', 'x'.repeat(25) + ' / jul']) expect(ornamentGreetingError(text)).not.toBeNull();
});

it('leder snabbköp av julkulan till det obligatoriska namnvalet', () => {
  render(<MemoryRouter><CartProvider><ProductCard product={{ ...product, slug: 'julkula-med-namn', name: 'Julkula med namn' }} /></CartProvider></MemoryRouter>);
  expect(screen.getByRole('link', { name: 'Välj personlig text till Julkula med namn' })).toHaveAttribute('href', '/produkter/julkula-med-namn');
  expect(screen.queryByRole('button', { name: /Lägg Julkula med namn/ })).not.toBeInTheDocument();
});

it('kräver namn på Signature och låter kunden köpa beställningsvaran med rätt namn', async () => {
  const signature = { ...product, id: 'signature', slug: 'nyar-personlig-bordsplacering', name: 'Signature', category: 'nyar', stock: 0, price: 135 };
  vi.mocked(fetchProduct).mockResolvedValue({ product: signature, related: [] });
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/produkter/nyar-personlig-bordsplacering']}><CartProvider><Routes><Route path="/produkter/:slug" element={<ProductPage />} /><Route path="/varukorg" element={<div>Varukorg</div>} /></Routes><CartProof /></CartProvider></MemoryRouter>);
  const input = await screen.findByLabelText('Namn på namnstället');
  const buy = screen.getByRole('button', { name: 'Köp nu' });
  expect(buy).toBeEnabled();
  await user.click(buy);
  expect(screen.getByRole('alert')).toHaveTextContent('Skriv namnet');
  await user.type(input, 'Åsa');
  await user.click(buy);
  expect(screen.getByText('Varukorg')).toBeVisible();
  expect(JSON.parse(screen.getByTestId('cart-items').textContent!)[0]).toMatchObject({ personalization:'Åsa', unitPrice:135, madeToOrder:true });
});

it('leder fast mobilköpknapp till namnvalet utan att lägga odekorerad vara i varukorgen', async () => {
  window.localStorage.clear();
  vi.mocked(fetchProduct).mockResolvedValue({ product, related: [] });
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/produkter/namnornament']}><CartProvider><Routes><Route path="/produkter/:slug" element={<ProductPage />} /></Routes><CartProof /></CartProvider></MemoryRouter>);
  const name = await screen.findByLabelText('Namn på ornamentet');
  await user.click(screen.getByRole('button', { name: 'Välj personlig text och köp' }));
  expect(name).toHaveFocus();
  expect(screen.getByRole('alert')).toHaveTextContent('Skriv namnet');
  expect(JSON.parse(screen.getByTestId('cart-items').textContent!)).toHaveLength(0);
});


it('kräver egen skylttext och för över två olika personliga skyltar med korrekt pris', async () => {
  const sign = { ...product, id: 'p-skylt-husnummer', slug: 'skylt-husnummer', name: 'Klassiskt husnummer', category: 'ovriga-skyltar', stock: 0, price: 179 };
  vi.mocked(fetchProduct).mockResolvedValue({ product: sign, related: [] });
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/produkter/skylt-husnummer']}><CartProvider><Routes><Route path="/produkter/:slug" element={<ProductPage />} /></Routes><CartProof /></CartProvider></MemoryRouter>);
  const input = await screen.findByLabelText('Önskad text på skylten');
  await user.click(screen.getByRole('button', { name: 'Lägg i varukorg' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Skriv texten');
  expect(JSON.parse(screen.getByTestId('cart-items').textContent!)).toHaveLength(0);
  await user.type(input, '24B / Lindgatan');
  await user.click(screen.getByRole('button', { name: 'Lägg i varukorg' }));
  await user.clear(input); await user.type(input, '12 / Åvägen');
  await user.click(screen.getByRole('button', { name: 'Lägg i varukorg' }));
  const items = JSON.parse(screen.getByTestId('cart-items').textContent!);
  expect(items.map((item: { personalization:string }) => item.personalization)).toEqual(['24B / Lindgatan', '12 / Åvägen']);
  expect(items.every((item: { unitPrice: number; madeToOrder: boolean }) => item.unitPrice === 179 && item.madeToOrder)).toBe(true);
  expect(screen.getByRole('link', {name:'Designa egen skylt'})).toHaveAttribute('href','/designa-skylt');
});

it('leder skyltkortets Köp nu till personliga textvalet', () => {
  render(<MemoryRouter><CartProvider><ProductCard product={{ ...product, slug:'namnskylt-art-deco', category:'namnbrickor-skyltar', price:149, stock:0 }} /></CartProvider></MemoryRouter>);
  expect(screen.getByRole('link',{name:'Köp nu'})).toHaveAttribute('href','/produkter/namnskylt-art-deco');
});
