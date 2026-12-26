import { beforeEach, expect, it, vi } from 'vitest';
import { act, render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, Link } from 'react-router';
import { Header } from '../src/components/Header';
import { CartProvider } from '../src/lib/cart';
import { fetchConfig } from '../src/lib/api';

vi.mock('../src/lib/api', () => ({ fetchConfig: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(fetchConfig).mockResolvedValue({
    categories: [
      { id: 'skyltar', name: 'Skyltar', description: 'Skyltar' },
      { id: 'namnbrickor-skyltar', name: 'Namnskyltar', description: 'Namnskyltar', parentId: 'skyltar' },
      { id: 'ovriga-skyltar', name: 'Övriga skyltar', description: 'Övriga skyltar', parentId: 'skyltar' },
      { id: 'inredning', name: 'Hem & inredning', description: '' },
      { id: 'julkollektionen', name: 'Julkollektionen', description: '' },
      { id: 'nyar', name: 'Nyår', description: '' },
    ],
    materials: [], qualities: [],
    quoteLimits: { volumeCm3: { min: 1, max: 1 }, infill: { min: 1, max: 1 }, quantity: { min: 1, max: 1 } },
    shipping: { fee: 59, freeThreshold: 699 },
    upload: { maxBytes: 1200, extensions: ['.stl'] },
    payment: { provider: 'klarna', live: false },
  });
});

function LocationProof() {
  const { pathname, search } = useLocation();
  return <main><output data-testid="location">{pathname}{search}</output><Link to="/kontakt">Kontakta oss</Link></main>;
}

function openHeader() {
  return render(<MemoryRouter><CartProvider><Header /><LocationProof /></CartProvider></MemoryRouter>);
}

it('öppnar mobilmenyn, visar alla centrala länkar och bevarar kategoriadresser', async () => {
  openHeader();
  const user = userEvent.setup();
  const toggle = screen.getByRole('button', { name: 'Öppna meny' });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('navigation', { name: 'Mobil huvudmeny' })).not.toBeInTheDocument();
  await user.click(toggle);
  const mobile = screen.getByRole('navigation', { name: 'Mobil huvudmeny' });
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect(toggle).toHaveAttribute('aria-controls', mobile.id);
  for (const [name, href] of [
    ['Alla produkter', '/produkter'],
    ['Egen print', '/egen-print'],
    ['Foto till 3D', '/litofan'],
    ['Fyndhörnan', '/fyndhornan'],
    ['Om oss', '/om-oss'],
    ['Hem & inredning', '/kategori/inredning'],
    ['Julkollektionen', '/julkollektionen'],
    ['Nyår', '/kategori/nyar'],
  ]) expect(await within(mobile).findByRole('link', { name })).toHaveAttribute('href', href);
  expect(within(mobile).getByRole('link', { name: 'Alla produkter' })).toHaveFocus();
  await user.click(within(mobile).getByRole('link', { name: 'Nyår' }));
  expect(screen.getByTestId('location')).toHaveTextContent('/kategori/nyar');
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
});

it('stänger mobilmenyn med Escape, klick utanför eller fokus utanför', async () => {
  openHeader();
  const user = userEvent.setup();
  const toggle = screen.getByRole('button', { name: 'Öppna meny' });
  await user.click(toggle);
  await user.keyboard('{Escape}');
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(toggle).toHaveFocus();
  await user.click(toggle);
  await user.click(screen.getByTestId('location'));
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await user.click(toggle);
  const outside = screen.getByRole('link', { name: 'Kontakta oss' });
  act(() => outside.focus());
  await waitFor(() => expect(toggle).toHaveAttribute('aria-expanded', 'false'));
});

it('byter mellan sökfält och mobilmeny, och behåller sökvägen', async () => {
  openHeader();
  const user = userEvent.setup();
  const toggle = screen.getByRole('button', { name: 'Öppna meny' });
  const search = screen.getByRole('button', { name: 'Sök bland produkterna' });
  await user.click(toggle);
  await user.click(search);
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  const field = screen.getByRole('searchbox');
  expect(field).toHaveFocus();
  await user.keyboard('{Escape}');
  expect(search).toHaveFocus();
  expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  await user.click(search);
  await user.click(toggle);
  expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  await user.click(search);
  await user.type(screen.getByRole('searchbox'), 'vas');
  await user.click(screen.getByRole('button', { name: 'Sök' }));
  expect(screen.getByTestId('location')).toHaveTextContent('/produkter?sok=vas');
  expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
});

it('behåller datorns meny och varukorg', async () => {
  openHeader();
  const user = userEvent.setup();
  const nav = screen.getByRole('navigation', { name: 'Huvudmeny' });
  const store = within(nav).getByRole('button', { name: 'Butik' });
  await user.click(store);
  expect(await within(nav).findByRole('link', { name: 'Nyår' })).toHaveAttribute('href', '/kategori/nyar');
  await user.keyboard('{Escape}');
  expect(store).toHaveFocus();
  expect(store).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByRole('link', { name: 'Varukorg med 0 artiklar' })).toHaveAttribute('href', '/varukorg');
});


it('visar tydligt underkategorier till Skyltar i både mobil- och datormeny', async () => {
  openHeader(); const user = userEvent.setup();
  const menu = screen.getByRole('button',{name:'Öppna meny'});
  await user.click(menu);
  const mobile = screen.getByRole('navigation',{name:'Mobil huvudmeny'});
  expect(await within(mobile).findByRole('link',{name:'Skyltar'})).toHaveAttribute('href','/kategori/skyltar');
  expect(within(mobile).getByRole('link',{name:'Namnskyltar'})).toHaveAttribute('href','/kategori/namnbrickor-skyltar');
  expect(within(mobile).getByRole('link',{name:'Övriga skyltar'})).toHaveAttribute('href','/kategori/ovriga-skyltar');
  for (const [name, size] of [['Skyltar', '21'], ['Namnskyltar', '18'], ['Övriga skyltar', '18']]) {
    const icons = within(mobile).getByRole('link', {name}).querySelectorAll('svg');
    expect(icons).toHaveLength(2);
    expect(icons[0]).toHaveAttribute('width', size);
    expect(icons[0]!.querySelector('rect')).toHaveAttribute('width', '18');
  }
  await user.keyboard('{Escape}');
  const desktop = screen.getByRole('navigation',{name:'Huvudmeny'});
  await user.click(within(desktop).getByRole('button',{name:'Butik'}));
  expect(await within(desktop).findByRole('link',{name:'Skyltar'})).toHaveAttribute('href','/kategori/skyltar');
  expect(within(desktop).getByRole('link',{name:'Namnskyltar'})).toHaveAttribute('href','/kategori/namnbrickor-skyltar');
  expect(within(desktop).getByRole('link',{name:'Övriga skyltar'})).toHaveAttribute('href','/kategori/ovriga-skyltar');
  for (const [name, size] of [['Skyltar', '24'], ['Namnskyltar', '18'], ['Övriga skyltar', '18']]) {
    const icons = within(desktop).getByRole('link', {name}).querySelectorAll('svg');
    expect(icons).toHaveLength(2);
    expect(icons[0]).toHaveAttribute('width', size);
    expect(icons[0]!.querySelector('rect')).toHaveAttribute('width', '18');
  }
});
