import { expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { ProductPage } from '../src/pages/ProductPage';
import { ProductCard } from '../src/components/ProductCard';
import { CartProvider, useCart } from '../src/lib/cart';
import { fetchProduct } from '../src/lib/api';
import type { Product } from '../src/types';

vi.mock('../src/lib/api', () => ({ fetchProduct: vi.fn(), fetchConfig: vi.fn().mockResolvedValue({ shipping: { fee: 59, freeThreshold: 699 } }) }));
const image = (id: string) => ({ id, url: `/${id}.webp`, fileName: `${id}-visualisering.webp` });
const product: Product = { id: 'dragon', slug: 'flexi-drake', name: 'Flexi drake', tagline: 'Drake', description: 'En drake.', category: 'prylar', price: 249, material: 'pla', finish: 'Silk', printTimeHours: 2, dimensions: { width: 100, depth: 100, height: 100 }, weightGrams: 100, colors: ['Silk koppar', 'Silk lila'], sizes: [{ id: 'mini', name: 'Mini', priceDelta: 0 }, { id: 'stor', name: 'Stor', priceDelta: 100 }], highlights: [], stock: 20, rating: 0, reviewCount: 0, featured: false, art: { shape: 'dragon', tone: 'benvit' }, image: image('copper'), variantImages: [{ color: 'Silk lila', size: 'mini', image: image('purple-mini') }, { color: 'Silk lila', size: 'stor', image: image('purple-large') }] };
function CartProof() { return <output data-testid="cart-proof">{JSON.stringify(useCart().items)}</output>; }
it('visar rätt beständigt artikelnummer när färg och storlek ändras', async () => {
  vi.mocked(fetchProduct).mockResolvedValue({ product: { ...product, articleNumber:'FL-P-0042', articles:[
    {articleNumber:'FL-P-0042-001',color:'Silk koppar',size:'mini'},
    {articleNumber:'FL-P-0042-002',color:'Silk koppar',size:'stor'},
    {articleNumber:'FL-P-0042-003',color:'Silk lila',size:'mini'},
    {articleNumber:'FL-P-0042-004',color:'Silk lila',size:'stor'},
  ] }, related: [] });
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/produkter/flexi-drake']}><CartProvider><Routes><Route path="/produkter/:slug" element={<ProductPage />} /></Routes></CartProvider></MemoryRouter>);
  expect(await screen.findByText('FL-P-0042-001')).toBeInTheDocument();
  expect(screen.getByText('Färg', { exact: true })).toBeInTheDocument();
  await user.click(screen.getByRole('button',{name:'Silk lila'}));
  expect(screen.getByText('FL-P-0042-003')).toBeInTheDocument();
  await user.click(screen.getByRole('button',{name:'Stor'}));
  expect(screen.getByText('FL-P-0042-004')).toBeInTheDocument();
});
it('byter mått, vikt och printtid tillsammans med valt utförande och märker uppskattningar', async () => {
  vi.mocked(fetchProduct).mockResolvedValue({ product: { ...product, productionEstimated: true, productionNote: 'Ett valt set.', sizes: [
    { id: 'mini', name: 'Lös figur', priceDelta: 0, dimensions: { width: 47, depth: 33, height: 100 }, weightGrams: 35, printTimeHours: 3 },
    { id: 'set', name: 'Hela setet', priceDelta: 100, dimensions: { width: 74, depth: 38, height: 100 }, weightGrams: 210, printTimeHours: 18 },
  ] }, related: [] });
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/produkter/flexi-drake']}><CartProvider><Routes><Route path="/produkter/:slug" element={<ProductPage />} /></Routes></CartProvider></MemoryRouter>);
  expect(await screen.findByText('Ca 35 g')).toBeInTheDocument();
  expect(screen.getByText(/inte uppmätta eller beräknade i skrivarprogrammet/)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Hela setet' }));
  expect(screen.getByText('Ca 210 g')).toBeInTheDocument();
  expect(screen.getByText('74 × 38 × 100 mm')).toBeInTheDocument();
  expect(screen.getByText('Ca 18 h')).toBeInTheDocument();
});
it('märker kontrollslicade estimat som beräknade i skrivarprogrammet men inte provutskrivna', async () => {
  vi.mocked(fetchProduct).mockResolvedValue({ product: { ...product, slug: 'nyar-artdeco-skal-2027', name: 'Happy New Year 2027', category: 'nyar', price: 599, stock: 0, productionEstimated: true, productionNote: 'Kontrollslicad på Bambu Lab A2L. Faktisk provutskrift återstår.', sizes: undefined }, related: [] });
  render(<MemoryRouter initialEntries={['/produkter/nyar-artdeco-skal-2027']}><CartProvider><Routes><Route path="/produkter/:slug" element={<ProductPage />} /></Routes></CartProvider></MemoryRouter>);
  expect(await screen.findByText(/beräknade i skrivarprogrammet, inte uppmätta vid provutskrift/)).toBeInTheDocument();
  expect(screen.queryByText(/inte uppmätta eller beräknade i skrivarprogrammet/)).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Köp nu' })).toBeEnabled();
});

it('byter bild vid färg- och storleksval och sparar vald bild i varukorgen', async () => {
  window.localStorage.clear();
  vi.mocked(fetchProduct).mockResolvedValue({ product: { ...product, dimensionsEstimated: true, specificationsPending: true, weightGrams: 0, printTimeHours: 0, sizes: product.sizes?.map(size => ({ ...size, dimensions: size.id === 'mini' ? { width: 47, depth: 160, height: 60 } : { width: 110, depth: 380, height: 140 } })) }, related: [] });
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/produkter/flexi-drake']}><CartProvider><Routes><Route path="/produkter/:slug" element={<ProductPage />} /></Routes><CartProof /></CartProvider></MemoryRouter>);
  const photo = await screen.findByRole('img', { name: 'Flexi drake' });
  expect(photo).toHaveAttribute('src', '/copper.webp');
  expect(screen.getByText('Ca 47 × 160 × 60 mm')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Silk lila' }));
  expect(photo).toHaveAttribute('src', '/purple-mini.webp');
  await user.click(screen.getByRole('button', { name: /Stor/ }));
  expect(photo).toHaveAttribute('src', '/purple-large.webp');
  expect(screen.getByText('Ca 110 × 380 × 140 mm')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Lägg i varukorg' }));
  await waitFor(() => expect(screen.getByTestId('cart-proof')).toHaveTextContent('purple-large'));
  expect(screen.getByTestId('cart-proof')).toHaveTextContent('Silk lila');
});

it('väljer ornament med och utan årtal och sparar utförandet i varukorgen', async () => {
  window.localStorage.clear();
  const ornament = { ...product, slug: 'julkula-med-namn', name: 'Julkula med namn', price: 149, colors: ['Benvit'], optionLabel: 'Årtal', sizes: [{ id: 'utan-artal', name: 'Utan årtal', priceDelta: 0 }, { id: 'med-artal', name: 'Med årtal (2026)', priceDelta: 0 }, { id: 'utan-artal-med-malarpaket', name: 'Utan årtal · med målarpaket', priceDelta: 100 }, { id: 'med-artal-med-malarpaket', name: 'Med årtal · med målarpaket', priceDelta: 100 }], variantImages: [{ color: 'Benvit', size: 'utan-artal', image: image('without-year') }, { color: 'Benvit', size: 'med-artal', image: image('with-year') }] };
  vi.mocked(fetchProduct).mockResolvedValue({ product: ornament, related: [] });
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/produkter/julkula-med-namn']}><CartProvider><Routes><Route path="/produkter/:slug" element={<ProductPage />} /></Routes><CartProof /></CartProvider></MemoryRouter>);
  const photo = await screen.findByRole('img', { name: 'Julkula med namn' });
  await waitFor(() => expect(photo).toHaveAttribute('src', '/without-year.webp'));
  expect(screen.getByText('Årtal')).toBeInTheDocument();
  expect(screen.queryByText('Färg', { exact: true })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^Benvit$/ })).not.toBeInTheDocument();
  const name = screen.getByLabelText('Namn på julkulan');
  await user.click(screen.getByRole('button', { name: 'Lägg i varukorg' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Skriv namnet som ska stå på julkulan');
  expect(JSON.parse(screen.getByTestId('cart-proof').textContent!)).toHaveLength(0);
  await user.type(name, 'Åsa');
  expect(screen.getByRole('img', { name: 'Förhandsvisning av julkula med namnet Åsa' })).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Med årtal (2026)' }));
  expect(screen.getByRole('img', { name: 'Förhandsvisning av julkula med namnet Åsa och årtal 2026' })).toBeVisible();
  expect(photo).toHaveAttribute('src', '/with-year.webp');
  await user.click(screen.getByRole('button', { name: 'Lägg i varukorg' }));
  await waitFor(() => expect(screen.getByTestId('cart-proof')).toHaveTextContent('Med årtal (2026)'));
  expect(screen.getByTestId('cart-proof')).toHaveTextContent('Benvit');
  await user.clear(name);
  await user.type(name, 'Hugo');
  await user.click(screen.getByRole('button', { name: 'Med årtal · med målarpaket' }));
  await user.click(screen.getByRole('button', { name: 'Lägg i varukorg' }));
  await user.click(screen.getByRole('button', { name: 'Utan årtal · med målarpaket' }));
  expect(screen.getByRole('img', { name: 'Förhandsvisning av julkula med namnet Hugo' })).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Lägg i varukorg' }));
  const items = JSON.parse(screen.getByTestId('cart-proof').textContent!);
  expect(items.map((item: any) => [item.personalization, item.size, item.unitPrice])).toEqual([
    ['Åsa', 'med-artal', 149], ['Hugo', 'med-artal-med-malarpaket', 249], ['Hugo', 'utan-artal-med-malarpaket', 249],
  ]);
});

it('visar Bergstemplet som kommande beställningsvara till 6 999 kr utan köpmöjlighet', async () => {
  vi.mocked(fetchProduct).mockResolvedValue({
    product: { ...product, slug: 'bergstemplet-dekorskulptur', name: 'Bergstemplet 50 cm', price: 6999, description: 'Pump och LED-belysning ingår.' },
    related: [],
  });
  render(<MemoryRouter initialEntries={['/produkter/bergstemplet-dekorskulptur']}><CartProvider><Routes><Route path="/produkter/:slug" element={<ProductPage />} /></Routes></CartProvider></MemoryRouter>);
  expect(await screen.findByRole('heading', { name: 'Bergstemplet 50 cm' })).toBeVisible();
  expect(screen.getByText('Beställningsvara')).toBeVisible();
  expect(screen.getByText(/Kommande – kan inte beställas ännu/)).toBeVisible();
  expect(screen.getByText(/6\s999\s*kr/)).toBeVisible();
  expect(screen.getByText(/Leveranstid meddelas vid förfrågan/)).toBeVisible();
  expect(screen.getByText(/Pump och LED-belysning ingår/)).toBeVisible();
  expect(screen.queryByRole('button', { name: /köp nu|lägg i varukorg/i })).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /beställ en egen variant/i })).not.toBeInTheDocument();
  expect(screen.queryByText(/skickas inom 1–3 arbetsdagar/i)).not.toBeInTheDocument();
});

it('skiljer lagerförda varors avsändning från transporttid', async () => {
  vi.mocked(fetchProduct).mockResolvedValue({ product, related: [] });
  render(<MemoryRouter initialEntries={['/produkter/flexi-drake']}><CartProvider><Routes><Route path="/produkter/:slug" element={<ProductPage />} /></Routes></CartProvider></MemoryRouter>);
  expect(await screen.findByRole('button', { name: 'Köp nu' })).toBeEnabled();
  expect(screen.getByText(/Lagerförd vara: skickas normalt inom 1–3 arbetsdagar/)).toBeVisible();
  expect(await screen.findByText(/Normalt 1–4 vardagar efter avsändning/)).toBeVisible();
});

it('behåller mått och printtid men ersätter köpflödet med offert för specialbeställningar', async () => {
  vi.mocked(fetchProduct).mockResolvedValue({
    product: { ...product, slug: 'hjalmlampa', name: 'Hjälmlampa', category: 'specialbestallningar', price: 0, sizes: undefined, specificationsPending: true, printTimeHours: 19, dimensions: { width: 0, depth: 0, height: 150 } },
    related: [],
  });
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/produkter/hjalmlampa']}><CartProvider><Routes>
    <Route path="/produkter/:slug" element={<ProductPage />} />
    <Route path="/egen-print" element={<h2>Offertförfrågan</h2>} />
  </Routes></CartProvider></MemoryRouter>);
  expect(await screen.findByText('Pris på förfrågan')).toBeVisible();
  expect(screen.getByText('19 h')).toBeVisible();
  expect(screen.getByText('Höjd: 150 mm')).toBeVisible();
  expect(screen.queryByText(/PLA Silk/)).not.toBeInTheDocument();
  expect(screen.queryByText(/^0\s*kr$/)).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /köp nu|lägg i varukorg/i })).not.toBeInTheDocument();
  const link = screen.getByRole('link', { name: 'Begär offert' });
  expect(link).toHaveAttribute('href', '/egen-print?offert=1&produkt=hjalmlampa');
  await user.click(link);
  expect(screen.getByRole('heading', { name: 'Offertförfrågan' })).toBeVisible();
});

it('visar fast pris men har inget köpflöde för specialbeställd Skull', async () => {
  vi.mocked(fetchProduct).mockResolvedValue({
    product: { ...product, slug: 'skull', name: 'Dödskallen med hörlurar', category: 'specialbestallningar', price: 1900, sizes: undefined, description: 'LED ingår.' },
    related: [],
  });
  render(<MemoryRouter initialEntries={['/produkter/skull']}><CartProvider><Routes><Route path="/produkter/:slug" element={<ProductPage />} /></Routes></CartProvider></MemoryRouter>);
  expect(await screen.findByText(/^1\s900\s*kr$/)).toBeVisible();
  expect(screen.getByText('LED ingår.')).toBeVisible();
  expect(screen.queryByText('Pris på förfrågan')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /köp nu|lägg i varukorg/i })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Begär offert' })).toHaveAttribute('href', '/egen-print?offert=1&produkt=skull');
});

it('visar priset i produktens huvud, bevarar variantpris och länkar till rätt variant för offert', async () => {
  window.localStorage.clear();
  vi.mocked(fetchProduct).mockResolvedValue({ product, related: [] });
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/produkter/flexi-drake']}><CartProvider><Routes><Route path="/produkter/:slug" element={<ProductPage />} /></Routes><CartProof /></CartProvider></MemoryRouter>);
  const heading = (await screen.findByRole('heading', { name: 'Flexi drake' })).closest('.product-heading')!;
  expect(heading.querySelector('.product-top-price')).toHaveTextContent(/249\s*kr/);
  const sticky = screen.getByRole('button', { name: 'Välj alternativ och köp' });
  await user.click(sticky);
  expect(screen.getByRole('button', { name: 'Silk koppar' })).toHaveFocus();
  expect(JSON.parse(screen.getByTestId('cart-proof').textContent!)).toHaveLength(0);
  await user.click(screen.getByRole('button', { name: 'Stor' }));
  expect(heading.querySelector('.product-top-price')).toHaveTextContent(/349\s*kr/);
  expect(screen.getByRole('link', { name: 'Beställ en egen variant' })).toHaveAttribute('href', '/egen-print?offert=1&produkt=flexi-drake&storlek=stor');
  await user.click(screen.getByRole('button', { name: 'Öka antal' }));
  expect(screen.getByLabelText('Fast köpmeny')).toHaveTextContent(/698\s*kr/);
});

it('visar preliminär maskintid före köp utan att utlova leverans innan nyår', async () => {
  const newYear = { ...product, slug: 'nyar-midnight-flaskstall', name: 'Midnight', category: 'nyar', stock: 0, price: 285, printTimeHours: 9.5, sizes: undefined, colors: ['Svart'] };
  vi.mocked(fetchProduct).mockResolvedValue({ product: newYear, related: [] });
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/produkter/nyar-midnight-flaskstall']}><CartProvider><Routes><Route path="/produkter/:slug" element={<ProductPage />} /></Routes></CartProvider></MemoryRouter>);
  expect(await screen.findByText(/Beräknad maskintid: ca 9,5 h per exemplar/)).toBeVisible();
  expect(screen.getByText(/Leverans före nyår kan inte garanteras/)).toBeVisible();
  expect(screen.queryByText(/skickas normalt inom 1–3 arbetsdagar/)).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Öka antal' }));
  expect(screen.getByText(/Beräknad maskintid: ca 19 h för valt antal/)).toBeVisible();
});

it('visar Helix i Kök med pris på förfrågan, inga uppdiktade mått och utan köpknapp', async () => {
  vi.mocked(fetchProduct).mockResolvedValue({
    product: { ...product, slug: 'helix-fruktskal', name: 'Helix – dekorationsskål', category: 'kok', price: 0, stock: 0,
      specificationsPending: true, printTimeHours: 0, weightGrams: 0, dimensions: { width: 0, depth: 0, height: 0 },
      sizes: undefined, colors: ['Svart / guld'], image: undefined, variantImages: undefined },
    related: [],
  });
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/produkter/helix-fruktskal']}><CartProvider><Routes>
    <Route path="/produkter/:slug" element={<ProductPage />} />
    <Route path="/egen-print" element={<h2>Offertförfrågan</h2>} />
  </Routes></CartProvider></MemoryRouter>);
  expect(await screen.findByText('Pris på förfrågan')).toBeVisible();
  expect(screen.getAllByText('Fastställs inför produktion').length).toBeGreaterThanOrEqual(3);
  expect(screen.queryByText(/^0\s*kr$/)).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /köp nu|lägg i varukorg/i })).not.toBeInTheDocument();
  const link = screen.getByRole('link', { name: 'Begär offert' });
  expect(link).toHaveAttribute('href', '/egen-print?offert=1&produkt=helix-fruktskal');
  await user.click(link);
  expect(screen.getByRole('heading', { name: 'Offertförfrågan' })).toBeVisible();
});

it('säljer Helix för 599 kr utan lager och visar ungefärlig printtid och fotokontext', async () => {
  window.localStorage.clear();
  vi.mocked(fetchProduct).mockResolvedValue({
    product: { ...product, slug: 'helix-fruktskal', name: 'Helix – dekorationsskål i svart och guld', category: 'kok', price: 599, stock: 0,
      specificationsPending: true, productionEstimated: true, productionNote: 'Cirka tre dygn enligt tillverkaren.',
      printTimeHours: 72, weightGrams: 0, dimensions: { width: 0, depth: 0, height: 0 },
      sizes: undefined, colors: ['Svart / guld'], image: { id: 'studio', url: '/studio.webp', fileName: 'studio.webp' }, variantImages: undefined,
      galleryImages: [{ id: 'original', url: '/original.webp', fileName: 'original.webp', label: 'Originalfoto' }] },
    related: [],
  });
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/produkter/helix-fruktskal']}><CartProvider><Routes>
    <Route path="/produkter/:slug" element={<ProductPage />} />
    <Route path="/varukorg" element={<h2>Varukorg</h2>} />
  </Routes><CartProof /></CartProvider></MemoryRouter>);
  expect(await screen.findByText(/Uppskattad maskintid enligt tillverkaren: ca 3 d per exemplar/)).toBeVisible();
  expect(screen.getByText('Beställningsvara')).toBeVisible();
  expect(screen.getAllByText('Fastställs inför produktion').length).toBeGreaterThanOrEqual(3);
  expect(screen.getByText(/foto av utskrivet exemplar/)).toBeVisible();
  expect(screen.getByRole('img', { name: 'Helix – dekorationsskål i svart och guld' })).toHaveAttribute('src', '/studio.webp');
  const studio = screen.getByRole('button', { name: 'Studiobild' });
  const original = screen.getByRole('button', { name: 'Originalfoto' });
  expect(studio).toHaveAttribute('aria-pressed', 'true');
  await user.click(original);
  expect(original).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('img', { name: 'Helix – dekorationsskål i svart och guld' })).toHaveAttribute('src', '/original.webp');
  await user.click(studio);
  expect(screen.getByRole('img', { name: 'Helix – dekorationsskål i svart och guld' })).toHaveAttribute('src', '/studio.webp');
  await user.click(original);
  expect(screen.queryByText(/skickas normalt inom 1–3 arbetsdagar/)).not.toBeInTheDocument();
  expect(screen.queryByText(/^0\s*kr$/)).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Köp nu' }));
  expect(screen.getByRole('heading', { name: 'Varukorg' })).toBeVisible();
  expect(JSON.parse(screen.getByTestId('cart-proof').textContent!)).toEqual([expect.objectContaining({ slug: 'helix-fruktskal', unitPrice: 599, madeToOrder: true, quantity: 1, image: expect.objectContaining({ id: 'studio' }) })]);
});

it('visar den primära studiobilden på produktkortet även när originalfoto finns i galleriet', () => {
  const helix = { ...product, slug: 'helix-fruktskal', name: 'Helix', category: 'kok', price: 599, stock: 0,
    sizes: undefined, colors: ['Svart / guld'], image: { id: 'studio', url: '/studio.webp', fileName: 'studio.webp' },
    variantImages: undefined, galleryImages: [{ id: 'original', url: '/original.webp', fileName: 'original.webp', label: 'Originalfoto' }] };
  const rendered = render(<MemoryRouter><CartProvider><ProductCard product={helix} /></CartProvider></MemoryRouter>);
  expect(rendered.container.querySelector('.product-card img')).toHaveAttribute('src', '/studio.webp');
  expect(rendered.container.querySelectorAll('.product-card img')).toHaveLength(1);
  expect(screen.getByRole('button', { name: 'Köp nu' })).toBeEnabled();
});

it('visar klickerkoncept utan uppdiktade specifikationer och låter kunden begära produktbunden offert', async () => {
  vi.mocked(fetchProduct).mockResolvedValue({
    product: { ...product, slug: 'klicker-cyber-reactor', name: 'Cyber Reactor – klicker', category: 'klickers', price: 0, stock: 0,
      specificationsPending: true, printTimeHours: 0, weightGrams: 0, dimensions: { width: 0, depth: 0, height: 0 },
      sizes: undefined, colors: ['Svart / neongrön / silver'], image: image('cyber-reactor'), variantImages: undefined },
    related: [],
  });
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/produkter/klicker-cyber-reactor']}><CartProvider><Routes>
    <Route path="/produkter/:slug" element={<ProductPage />} />
    <Route path="/egen-print" element={<h2>Offertförfrågan</h2>} />
  </Routes></CartProvider></MemoryRouter>);
  expect(await screen.findByText('Pris på förfrågan')).toBeVisible();
  expect(screen.getAllByText('Fastställs inför produktion').length).toBeGreaterThanOrEqual(3);
  expect(screen.queryByRole('button', { name: /köp nu|lägg i varukorg/i })).not.toBeInTheDocument();
  const link = screen.getByRole('link', { name: 'Begär offert' });
  expect(link).toHaveAttribute('href', '/egen-print?offert=1&produkt=klicker-cyber-reactor');
  await user.click(link);
  expect(screen.getByRole('heading', { name: 'Offertförfrågan' })).toBeVisible();
});
