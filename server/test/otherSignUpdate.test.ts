import { strict as assert } from 'node:assert';
import { it } from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { categories, products } from '../src/data/products.ts';
import { materials, qualities } from '../src/data/materials.ts';
import { categoryUpdateId } from '../src/categoryUpdate.ts';
import { newYearBowlUpdateId } from '../src/newYearBowlUpdate.ts';
import { helixUpdateId } from '../src/helixUpdate.ts';
import { clickerUpdateId } from '../src/clickerUpdate.ts';
import { nameSignUpdateId } from '../src/nameSignUpdate.ts';
import { allProducts, deleteProduct, resetCatalogCache, updateProduct, publishedProducts } from '../src/catalog.ts';
import { updateOtherSigns, otherSignUpdateId } from '../src/otherSignUpdate.ts';
import { otherSignSlugs, isQuoteOnlyProduct, isMadeToOrderProduct } from '../src/productAvailability.ts';
import { parseOrderLines, ValidationError } from '../src/validation.ts';
import { parseProductInput } from '../src/catalogValidation.ts';

const fixture = () => ({
  products: [structuredClone({ ...products[0]!, price: 888, description: 'Säljarens egen beskrivning som aldrig får ersättas.' })],
  categories: [...structuredClone(categories).filter(c => c.id !== 'ovriga-skyltar'),
    { id: 'ovriga-skyltar', name: 'Övriga skyltar', description: 'Övriga skyltar' }],
  materials: structuredClone(materials),
  qualities: structuredClone(qualities),
  appliedUpdates: ['sign-category-hierarchy-2026-12-26', categoryUpdateId, newYearBowlUpdateId, helixUpdateId, clickerUpdateId, nameSignUpdateId, 'older-seller-update'],
});

it('adds exactly the ten selected other signs without guessed prices, stock or specifications, only if category exists', () => {
  const prior = fixture();
  const added = updateOtherSigns(prior);
  assert.deepEqual(added.products.slice(0, -10), prior.products);
  assert.equal(added.categories, prior.categories);
  assert.equal(added.materials, prior.materials);
  assert.equal(added.qualities, prior.qualities);
  assert.deepEqual(added.appliedUpdates, [...prior.appliedUpdates, otherSignUpdateId]);
  const listings = added.products.slice(-10);
  assert.deepEqual(listings.map(p => p.slug), otherSignSlugs);
  assert.equal(new Set(listings.map(p => p.image?.id)).size, 10);
  for (const product of listings) {
    assert.equal(product.category, 'ovriga-skyltar');
    assert.equal(product.published, true);
    assert.equal(product.price, 0);
    assert.equal(product.stock, 0);
    assert.equal(product.specificationsPending, true);
    assert.equal(product.printTimeHours, 0);
    assert.equal(product.weightGrams, 0);
    assert.deepEqual(product.dimensions, { width: 0, depth: 0, height: 0 });
    assert.match(product.description, /designvisualisering för 3D-print, inte ett foto/);
    assert.match(product.description, /önskade mått, text, färger, användning och placering/);
    assert.match(product.description, /ingår bara om det uttryckligen avtalas/);
    assert.ok(product.image?.url.startsWith('/images/catalog-seed/'));
    assert.equal(isQuoteOnlyProduct(product), true);
    assert.equal(isQuoteOnlyProduct({ ...product, price: 199 }), false);
    assert.equal(isMadeToOrderProduct(product), false);
  }
  assert.match(listings[0]!.description, /24B och Lindgatan är exempel/);
  assert.match(listings[3]!.description, /Väggarm, rep och monteringsdetaljer ingår inte/);
  assert.match(listings[4]!.description, /inte certifierad tillgänglighets- eller säkerhetsskylt/);
  assert.match(listings[5]!.description, /inte säkerhets- eller utrymningsskylt/);
  assert.equal(isMadeToOrderProduct({ slug: 'helix-fruktskal', category: 'kok', price: 599 }), true);
  assert.equal(isQuoteOnlyProduct({ slug: 'namnskylt-art-deco', category: 'namnbrickor-skyltar', price: 0 }), true);
  assert.equal(isQuoteOnlyProduct({ slug: 'unrelated', category: 'ovriga-skyltar', price: 199 }), false);
  assert.equal(updateOtherSigns(added), added);
  const noCategory = { ...prior, categories: prior.categories.filter(c => c.id !== 'ovriga-skyltar') };
  assert.equal(updateOtherSigns(noCategory), noCategory);
});

it('preserves existing seller designs and drafts, rejects collisions, and never restores deleted products', () => {
  const prior = fixture();
  const existing = { ...prior, products: [...prior.products,
    { ...prior.products[0]!, id:'seller-created', slug: 'skylt-oppet-stangt', name: 'Eget öppet/stängt-koncept', category: 'ovriga-skyltar', price: 777, stock: 5, published:false },
    { ...prior.products[0]!, id:'seller-wc', slug: 'egen-wc', name: 'WC – dörrskylt', category: 'namnbrickor-skyltar', price: 1, published:false },
    { ...prior.products[0]!, id:'menu-other', slug: 'nyar-gala-menystall', name: 'Meny – menyställ', category: 'nyar' }] };
  const migrated = updateOtherSigns(existing);
  assert.deepEqual(migrated.products.slice(0, -8), existing.products);
  assert.equal(migrated.products.filter(p => p.slug === 'skylt-oppet-stangt').length, 1);
  assert.equal(migrated.products.filter(p => p.slug === 'skylt-wc').length, 0);
  assert.equal(migrated.products.filter(p => p.slug === 'skylt-menystall').length, 1);
  assert.ok(migrated.appliedUpdates.includes(otherSignUpdateId));
  const removed = { ...migrated, products: existing.products };
  assert.equal(updateOtherSigns(removed), removed);
  const collision = { ...prior, products: [{ ...prior.products[0]!, id: 'p-skylt-reception' }] };
  assert.equal(updateOtherSigns(collision), collision);
});

it('persists ten products with owner-approved pricing with a backup and preserves future administrative changes', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'formlabb-other-signs-'));
  const keys = ['CATALOG_STORE', 'ARTICLE_STORE'] as const;
  const previous = keys.map(key => process.env[key]);
  const path = join(directory, 'catalog.json');
  process.env.CATALOG_STORE = path;
  process.env.ARTICLE_STORE = join(directory, 'articles.json');
  resetCatalogCache();
  try {
    const prior = fixture();
    await writeFile(path, JSON.stringify(prior), 'utf8');
    const listings = (await publishedProducts()).filter(p => p.category === 'ovriga-skyltar');
    assert.equal(listings.length, 10);
    assert.equal(new Set(listings.map(p => p.articleNumber)).size, 10);
    const listing = listings[0]!;
    await assert.rejects(() => parseOrderLines([{ productId: listing.id, quantity: 1, unitPrice: 1 }]), (error: unknown) =>
      error instanceof ValidationError && Object.keys(error.fields).some(message => message.endsWith('.personalization')));
    const lines = await parseOrderLines([{ productId: listing.id, quantity: 1, personalization:'24B / Lindgatan' }]);
    assert.equal(lines[0]?.unitPrice, 179);
    assert.equal(lines[0]?.madeToOrder, true);
    assert.equal(lines[0]?.personalization, '24B / Lindgatan');
    const backupPath = path + '.before-ovriga-skyltar-2026-12-26.json';
    assert.deepEqual(JSON.parse(await readFile(backupPath, 'utf8')), prior);
    const options = { categoryIds: prior.categories.map(c => c.id), materialIds: prior.materials.map(m => m.id) };
    const edited = await updateProduct(listing.id, parseProductInput({ ...listing, price: 199, tagline: 'Ny text från säljaren' }, options));
    assert.equal(edited.image?.url, listing.image?.url);
    assert.equal(isQuoteOnlyProduct(edited), false);
    resetCatalogCache();
    assert.equal((await allProducts()).find(product => product.id === listing.id)?.tagline, 'Ny text från säljaren');
    assert.equal((await allProducts()).find(product => product.id === listing.id)?.price, 199);
    await deleteProduct(listing.id);
    resetCatalogCache();
    assert.ok(!(await allProducts()).some(product => product.id === listing.id));
    assert.deepEqual(JSON.parse(await readFile(backupPath,'utf8')), prior);
    assert.ok(JSON.parse(await readFile(path,'utf8')).appliedUpdates.includes(otherSignUpdateId));
  } finally {
    keys.forEach((key, index) => {
      const value = previous[index];
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    });
    resetCatalogCache();
    await rm(directory, { recursive:true, force:true });
  }
});
