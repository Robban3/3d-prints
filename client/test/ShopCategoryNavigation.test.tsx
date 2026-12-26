import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { ShopPage } from '../src/pages/ShopPage';
import { fetchConfig, fetchProducts } from '../src/lib/api';

vi.mock('../src/lib/api', () => ({ fetchConfig: vi.fn(), fetchProducts: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(fetchConfig).mockResolvedValue({
    categories: [
      { id: 'skyltar', name: 'Skyltar', description: 'Skyltar' },
      { id: 'namnbrickor-skyltar', name: 'Namnskyltar', description: 'Namnskyltar', parentId: 'skyltar' },
      { id: 'ovriga-skyltar', name: 'Övriga skyltar', description: 'Övriga skyltar', parentId: 'skyltar' },
      { id: 'inredning', name: 'Hem & inredning', description: 'För hemmet' },
      { id: 'julkollektionen', name: 'Julkollektionen', description: 'För julen' },
      { id: 'halloween', name: 'Halloween', description: 'För Halloween' },
    ],
    materials: [{ id: 'petg', name: 'PETG', priceFactor: 1, description: '', traits: [] }],
    qualities: [],
    quoteLimits: { volumeCm3: { min: 1, max: 1 }, infill: { min: 1, max: 1 }, quantity: { min: 1, max: 1 } },
    shipping: { fee: 59, freeThreshold: 699 },
    upload: { maxBytes: 1200, extensions: ['.stl'] },
    payment: { provider: 'klarna', live: false },
  });
  vi.mocked(fetchProducts).mockResolvedValue({ products: [], total: 0 });
});

function LocationProof() {
  const { pathname, search } = useLocation();
  return <output data-testid="location">{pathname}{search}</output>;
}

function openShop(url: string) {
  return render(<MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route path="/produkter" element={<ShopPage />} />
      <Route path="/kategori/:categorySlug" element={<ShopPage />} />
      <Route path="/julkollektionen" element={<ShopPage christmasLanding />} />
      <Route path="/fyndhornan" element={<ShopPage bargains />} />
    </Routes>
    <LocationProof />
  </MemoryRouter>);
}

it('visar navigerbara kategorier över filtren och behåller sök, material och sortering', async () => {
  openShop('/kategori/inredning?sok=vas');
  const user = userEvent.setup();
  const nav = await screen.findByRole('navigation', { name: 'Handla efter kategori' });
  const categories = within(nav).getByRole('button', { name: 'Kategorier' });
  expect(categories).toHaveAttribute('aria-expanded', 'false');
  expect(within(nav).queryByRole('link', { name: 'Hem & inredning' })).not.toBeInTheDocument();
  await user.click(categories);
  expect(await within(nav).findByRole('link', { name: 'Hem & inredning' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('searchbox', { name: 'Sök' })).toBeVisible();
  expect(screen.queryByRole('combobox', { name: 'Material' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Filtrera & sortera' }));
  expect(screen.queryByRole('combobox', { name: 'Kategori' })).not.toBeInTheDocument();
  await user.selectOptions(screen.getByRole('combobox', { name: 'Material' }), 'petg');
  await user.selectOptions(screen.getByRole('combobox', { name: 'Sortering' }), 'price-desc');
  await user.click(within(nav).getByRole('link', { name: 'Halloween' }));
  expect(screen.getByTestId('location')).toHaveTextContent('/kategori/halloween?sok=vas');
  expect(categories).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByRole('searchbox', { name: 'Sök' })).toHaveValue('vas');
  expect(screen.getByRole('combobox', { name: 'Material' })).toHaveValue('petg');
  expect(screen.getByRole('combobox', { name: 'Sortering' })).toHaveValue('price-desc');
  await user.click(screen.getByRole('button', { name: 'Visa produkter' }));
  expect(screen.queryByRole('combobox', { name: 'Material' })).not.toBeInTheDocument();
  expect(screen.getByText('PETG · Högsta pris')).toBeVisible();
  await user.click(screen.getByRole('button', { name: /Filtrera & sortera/ }));
  expect(screen.getByRole('combobox', { name: 'Material' })).toHaveValue('petg');
  await waitFor(() => expect(fetchProducts).toHaveBeenLastCalledWith({ category: 'halloween' }));
});

it('behåller den kanoniska julrutten och tar bara bort kategorin vid återgång till alla', async () => {
  openShop('/kategori/halloween?sok=gran');
  const user = userEvent.setup();
  const nav = await screen.findByRole('navigation', { name: 'Handla efter kategori' });
  await user.click(within(nav).getByRole('button', { name: 'Kategorier' }));
  const christmas = await within(nav).findByRole('link', { name: 'Julkollektionen' });
  expect(christmas).toHaveAttribute('href', '/julkollektionen?sok=gran');
  await user.click(christmas);
  expect(screen.getByTestId('location')).toHaveTextContent('/julkollektionen?sok=gran');
  await user.click(await screen.findByRole('button', { name: 'Kategorier' }));
  expect(await screen.findByRole('link', { name: 'Julkollektionen', current: 'page' })).toBeVisible();
  await waitFor(() => expect(fetchProducts).toHaveBeenLastCalledWith({ category: 'julkollektionen' }));
  await user.click(screen.getByRole('link', { name: 'Alla produkter' }));
  expect(screen.getByTestId('location')).toHaveTextContent('/produkter?sok=gran');
  await user.click(screen.getByRole('button', { name: 'Kategorier' }));
  expect(screen.getByRole('link', { name: 'Alla produkter', current: 'page' })).toBeVisible();
});

it('ändrar inte Fyndhörnans kategoriurval eller rutt', async () => {
  openShop('/fyndhornan?sok=vas');
  const user = userEvent.setup();
  expect(screen.queryByRole('combobox', { name: 'Kategori' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Filtrera & sortera' }));
  await screen.findByRole('option', { name: 'Julkollektionen' });
  await user.selectOptions(screen.getByRole('combobox', { name: 'Kategori' }), 'julkollektionen');
  expect(screen.getByTestId('location')).toHaveTextContent('/fyndhornan?sok=vas&kategori=julkollektionen');
  expect(screen.queryByRole('navigation', { name: 'Handla efter kategori' })).not.toBeInTheDocument();
});

it('visar en bildbaserad kategoriöversikt på alla produkter och låter kunden fälla ihop den', async () => {
  openShop('/produkter');
  const user = userEvent.setup();
  const nav = await screen.findByRole('navigation', { name: 'Handla efter kategori' });
  const button = within(nav).getByRole('button', { name: 'Kategorier' });
  expect(button).toHaveAttribute('aria-expanded', 'true');
  const home = await within(nav).findByRole('link', { name: 'Hem & inredning' });
  expect(home).toHaveAttribute('href', '/kategori/inredning');
  expect(home.querySelector('img')?.getAttribute('alt')).toBe('');
  await user.click(button);
  expect(button).toHaveAttribute('aria-expanded', 'false');
  expect(within(nav).queryByRole('link', { name: 'Hem & inredning' })).not.toBeInTheDocument();
  expect(screen.getByRole('searchbox', { name: 'Sök' })).toBeVisible();
});

it('visar den godkända herobilden och riktiga HTML-rubriken på kategorirutter och gamla länkar', async () => {
  const app = openShop('/kategori/inredning');
  expect(await screen.findByRole('heading', { name: 'Hem & inredning', level: 1 })).toBeVisible();
  expect(document.querySelector('.category-hero-art')).toHaveAttribute('src', '/images/categories/inredning.webp');
  expect(await screen.findByText('Inga produkter just nu')).toBeVisible();
  expect(screen.getByRole('link', { name: /Få prisförslag/ })).toHaveAttribute('href', '/egen-print?offert=1');
  app.unmount();
  openShop('/produkter?kategori=inredning');
  expect(await screen.findByRole('heading', { name: 'Hem & inredning', level: 1 })).toBeVisible();
  expect(document.querySelector('.category-hero-art')).toHaveAttribute('src', '/images/categories/inredning.webp');
});

it('visar 404-vyn för en okänd category slug och inte hela sortimentet', async () => {
  openShop('/kategori/saknas');
  expect(await screen.findByRole('heading', { name: 'Sidan gick inte att printa' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Filtrera & sortera' })).not.toBeInTheDocument();
});


it('visar Skyltar som huvudkategori, båda underkategorierna samt designer och behåller sökningen', async () => {
  openShop('/kategori/skyltar?sok=namn');
  const user = userEvent.setup();
  expect(await screen.findByRole('heading', { name: 'Skyltar', level: 1 })).toBeVisible();
  expect(screen.getByRole('link', {name:'Designa din egen skylt'})).toHaveAttribute('href','/designa-skylt');
  const family = screen.getByRole('navigation', { name: 'Skyltar – underkategorier' });
  expect(within(family).getByRole('link', { name:'Alla skyltar' })).toHaveAttribute('aria-current', 'page');
  expect(within(family).getByRole('link', { name:'Övriga skyltar' })).toHaveAttribute('href', '/kategori/ovriga-skyltar?sok=namn');
  await user.click(within(family).getByRole('link', { name:'Namnskyltar' }));
  expect(await screen.findByRole('heading',{name:'Namnskyltar',level:1})).toBeVisible();
  expect(screen.getByRole('searchbox',{name:'Sök'})).toHaveValue('namn');
  expect(within(screen.getByRole('navigation',{name:'Brödsmulor'})).getByRole('link',{name:'Skyltar'})).toHaveAttribute('href','/kategori/skyltar');
  expect(fetchProducts).toHaveBeenLastCalledWith({category:'namnbrickor-skyltar'});
  expect(screen.getByRole('link',{name:'Designa din egen skylt'})).toHaveAttribute('href','/designa-skylt');
  await user.click(screen.getByRole('button',{name:'Kategorier'}));
  const nested = screen.getByRole('list',{name:'Underkategorier till Skyltar'});
  expect(within(nested).getByRole('link',{name:'Namnskyltar'})).toHaveAttribute('aria-current','page');
});
