import { expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { AppearanceProvider } from '../src/lib/appearance';
import { HomePage } from '../src/pages/HomePage';

vi.mock('../src/lib/api', async (original) => ({
  ...await original<typeof import('../src/lib/api')>(),
  fetchAppearance: vi.fn().mockResolvedValue({ appearance: { theme: 'nordic' } }),
  fetchConfig: vi.fn().mockResolvedValue({ upload: { extensions: ['.stl'], maxBytes: 104857600 } }),
  fetchProducts: vi.fn().mockResolvedValue({ products: [], total: 0 }),
}));

function Destination() {
  const { pathname, search } = useLocation();
  return <h1>{pathname}{search}</h1>;
}

it('visar fyra kategorier direkt efter kampanjen och öppnar vald kategori', async () => {
  render(
    <MemoryRouter>
      <AppearanceProvider>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/produkter" element={<Destination />} />
          <Route path="/kategori/:categorySlug" element={<Destination />} />
        </Routes>
      </AppearanceProvider>
    </MemoryRouter>,
  );

  const nav = await screen.findByRole('navigation', { name: 'Handla efter kategori' });
  const featured = await screen.findByRole('heading', { name: 'Utvalt för dig' });
  const section = nav.closest('section')!;
  expect(section.previousElementSibling).toHaveClass('season-hero');
  expect(section.nextElementSibling).toContainElement(featured);
  expect(within(nav).getAllByRole('link')).toHaveLength(4);
  expect(within(section).getByRole('link', { name: 'Alla kategorier' })).toHaveAttribute('href', '/produkter');
  await userEvent.click(within(nav).getByRole('link', { name: 'Kök & servering' }));
  expect(await screen.findByRole('heading', { level: 1, name: '/kategori/kok' })).toBeVisible();
});
