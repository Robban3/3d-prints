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
import { allProducts, deleteProduct, resetCatalogCache, updateProduct, publishedProducts } from '../src/catalog.ts';
import { updateNameSigns, nameSignUpdateId } from '../src/nameSignUpdate.ts';
import { nameSignSlugs, isQuoteOnlyProduct, isMadeToOrderProduct } from '../src/productAvailability.ts';
import { parseOrderLines, ValidationError } from '../src/validation.ts';
import { parseProductInput } from '../src/catalogValidation.ts';

const fixture = () => ({
  products: [structuredClone({ ...products[0]!, price: 888, description: 'Säljarens egen beskrivning som aldrig får ersättas.' })],
  categories: structuredClone(categories),
  materials: structuredClone(materials),
  qualities: structuredClone(qualities),
  appliedUpdates: [categoryUpdateId, newYearBowlUpdateId, helixUpdateId, clickerUpdateId, 'older-seller-update'],
});

it('adds exactly the approved ten personalized signs without guessed prices, stock or specifications', () => {
  const prior = fixture();
  const added = updateNameSigns(prior);
  assert.deepEqual(added.products.slice(0, -10), prior.products);
  assert.equal(added.categories, prior.categories);
  assert.equal(added.materials, prior.materials);
  assert.equal(added.qualities, prior.qualities);
  assert.deepEqual(added.appliedUpdates, [...prior.appliedUpdates, nameSignUpdateId]);
  const listings = added.products.slice(-10);
  assert.deepEqual(listings.map(p => p.slug), nameSignSlugs);
  assert.equal(new Set(listings.map(p => p.image?.id)).size, 10);
  for (const product of listings) {
    assert.equal(product.category, 'namnbrickor-skyltar');
    assert.equal(product.published, true);
    assert.equal(product.price, 0);
    assert.equal(product.stock, 0);
    assert.equal(product.specificationsPending, true);
    assert.equal(product.printTimeHours, 0);
    assert.equal(product.weightGrams, 0);
    assert.deepEqual(product.dimensions, { width: 0, depth: 0, height: 0 });
    assert.match(product.description, /namnet på produktbilden är enbart ett exempel/);
    assert.match(product.description, /Skriv önskat namn eller annan text i beskrivningen/);
    assert.match(product.description, /designvisualisering för 3D-print, inte ett foto/);
    assert.ok(product.image?.url.startsWith('/images/catalog-seed/'));
    assert.equal(isQuoteOnlyProduct(product), true);
    assert.equal(isQuoteOnlyProduct({ ...product, price: 199 }), false);
    assert.equal(isMadeToOrderProduct(product), false);
  }
  assert.match(listings[0]!.description, /inte en bricka av äkta silver/);
  assert.match(listings[0]!.description, /clips i fjäderstål/);
  assert.equal(isMadeToOrderProduct({ slug: 'helix-fruktskal', category: 'kok', price: 599 }), true);
  assert.equal(isQuoteOnlyProduct({ slug: 'klicker-cyber-reactor', category: 'klickers', price: 0 }), true);
  assert.equal(isQuoteOnlyProduct({ slug: 'unrelated', category: 'namnbrickor-skyltar', price: 199 }), false);
  assert.equal(updateNameSigns(added), added);
});

it('does not duplicate seller drafts or overwrite edits and does not restore a later deleted design', () => {
  const prior = fixture();
  const existing = { ...prior, products: [...prior.products,
    { ...prior.products[0]!, id:'seller-created', slug: 'egen-art-deco', name: 'Namnskylt Art Deco', category: 'namnbrickor-skyltar', price: 777, stock: 5, published:false },
    { ...prior.products[0]!, id:'seller-badge', slug: 'egen-vardbricka', name: 'Värdbricka', category: 'namnbrickor-skyltar', price: 1, published:false },
    { ...prior.products[0]!, id:'dragon-other', slug: 'drake-vas', name: 'Drake', category: 'inredning' }] };
  const migrated = updateNameSigns(existing);
  assert.deepEqual(migrated.products.slice(0, -8), existing.products);
  assert.equal(migrated.products.filter(p => p.slug === 'namnskylt-art-deco').length, 0);
  assert.equal(migrated.products.filter(p => p.slug === 'namnskylt-silverlook-vardbricka').length, 0);
  assert.equal(migrated.products.filter(p => p.slug === 'namnskylt-drake').length, 1);
  assert.ok(migrated.appliedUpdates.includes(nameSignUpdateId));
  const removed = { ...migrated, products: existing.products };
  assert.equal(updateNameSigns(removed), removed);
  const noCategory = { ...prior, categories: prior.categories.filter(c => c.id !== 'namnbrickor-skyltar') };
  assert.equal(updateNameSigns(noCategory), noCategory);
  const collision = { ...prior, products: [{ ...prior.products[0]!, id: 'p-namnskylt-drake' }] };
  assert.equal(updateNameSigns(collision), collision);
});

it('persists ten products with owner-approved pricing with private backup and preserves future seller changes', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'formlabb-name-signs-'));
  const keys = ['CATALOG_STORE', 'ARTICLE_STORE'] as const;
  const previous = keys.map(key => process.env[key]);
  const path = join(directory, 'catalog.json');
  process.env.CATALOG_STORE = path;
  process.env.ARTICLE_STORE = join(directory, 'articles.json');
  resetCatalogCache();
  try {
    const prior = fixture();
    await writeFile(path, JSON.stringify(prior), 'utf8');
    const listings = (await publishedProducts()).filter(p => p.category === 'namnbrickor-skyltar');
    assert.equal(listings.length, 10);
    assert.equal(new Set(listings.map(p => p.articleNumber)).size, 10);
    const listing = listings[0]!;
    await assert.rejects(() => parseOrderLines([{ productId: listing.id, quantity: 1, unitPrice: 1 }]), (error: unknown) =>
      error instanceof ValidationError && Object.keys(error.fields).some(message => message.endsWith('.personalization')));
    const lines = await parseOrderLines([{ productId: listing.id, quantity: 1, personalization:'24B / Lindgatan' }]);
    assert.equal(lines[0]?.unitPrice, 99);
    assert.equal(lines[0]?.madeToOrder, true);
    assert.equal(lines[0]?.personalization, '24B / Lindgatan');
    const backupPath = path + '.before-namnskyltar-exklusiv-v2-2026-12-26.json';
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
    assert.ok(JSON.parse(await readFile(path,'utf8')).appliedUpdates.includes(nameSignUpdateId));
  } finally {
    keys.forEach((key, index) => {
      const value = previous[index];
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    });
    resetCatalogCache();
    await rm(directory, { recursive:true, force:true });
  }
});
