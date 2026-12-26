import { nameSignUpdateId } from '../src/nameSignUpdate.ts';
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
import { allProducts, deleteProduct, resetCatalogCache, updateProduct, publishedProducts } from '../src/catalog.ts';
import { updateClickers, clickerUpdateId, clickerPriceUpdateId } from '../src/clickerUpdate.ts';
import { clickerSlugs, isQuoteOnlyProduct, isMadeToOrderProduct } from '../src/productAvailability.ts';
import { parseOrderLines, ValidationError } from '../src/validation.ts';
import { reserve, release, stockFor, resetStockCache } from '../src/stock.ts';
import { parseProductInput } from '../src/catalogValidation.ts';

const fixture = () => ({
  products: [structuredClone({ ...products[0]!, price: 888, description: 'Säljarens egen beskrivning som aldrig får ersättas.' })],
  categories: structuredClone(categories),
  materials: structuredClone(materials),
  qualities: structuredClone(qualities),
  appliedUpdates: [categoryUpdateId, nameSignUpdateId, newYearBowlUpdateId, helixUpdateId, 'older-seller-update'],
});

it('adds exactly the ten selected clickers with their own image and no guessed specs or stock', () => {
  const prior = fixture();
  const added = updateClickers(prior);
  assert.deepEqual(added.products.slice(0, -10), prior.products);
  assert.equal(added.categories, prior.categories);
  assert.equal(added.materials, prior.materials);
  assert.equal(added.qualities, prior.qualities);
  assert.deepEqual(added.appliedUpdates, [...prior.appliedUpdates, clickerUpdateId]);
  const listings = added.products.slice(-10);
  assert.deepEqual(listings.map(p => p.slug), clickerSlugs);
  assert.equal(new Set(listings.map(p => p.image?.id)).size, 10);
  for (const product of listings) {
    assert.equal(product.category, 'klickers');
    assert.equal(product.published, true);
    assert.equal(product.price, 0);
    assert.equal(product.stock, 0);
    assert.equal(product.specificationsPending, true);
    assert.equal(product.printTimeHours, 0);
    assert.equal(product.weightGrams, 0);
    assert.deepEqual(product.dimensions, { width: 0, depth: 0, height: 0 });
    assert.match(product.description, /designvisualisering, inte foto av en färdig produkt/);
    assert.match(product.description, /inte verifierade genom provutskrift/);
    assert.ok(product.image?.url.startsWith('/images/catalog-seed/'));
    assert.equal(isQuoteOnlyProduct(product), true);
    assert.equal(isMadeToOrderProduct(product), false);
    assert.equal(isMadeToOrderProduct({ ...product, price: 99 }), true);
  }
  assert.equal(isMadeToOrderProduct({ slug: 'unrelated', category: 'klickers', price: 99 }), false);
  assert.equal(isQuoteOnlyProduct({ slug: 'unrelated', category: 'klickers', price: 99 }), false);
  assert.equal(isMadeToOrderProduct({ slug: 'helix-fruktskal', category: 'kok', price: 599 }), true);
  assert.equal(updateClickers(added), added);
});

it('does not duplicate seller-created variants or unrelated same-name products, nor recreate a deletion', () => {
  const prior = fixture();
  const existing = { ...prior, products: [...prior.products,
    { ...prior.products[0]!, id:'seller-created', slug: 'egen-drakogat', name: 'Drakögat klicker', category: 'klickers', price: 777, stock: 5, published:false },
    { ...prior.products[0]!, id:'kraken-vase', slug: 'kraken-vas', name: 'Kraken', category: 'inredning' }] };
  const migrated = updateClickers(existing);
  assert.deepEqual(migrated.products.slice(0, -9), existing.products);
  assert.equal(migrated.products.filter(p => p.slug === 'klicker-drakogat').length, 0);
  assert.equal(migrated.products.filter(p => p.slug === 'klicker-kraken').length, 1);
  assert.ok(migrated.appliedUpdates.includes(clickerUpdateId));
  const removed = { ...migrated, products: existing.products };
  assert.equal(updateClickers(removed), removed);
  const noCategory = { ...prior, categories: prior.categories.filter(c => c.id !== 'klickers') };
  assert.equal(updateClickers(noCategory), noCategory);
  const collision = { ...prior, products: [{ ...prior.products[0]!, id: 'p-klicker-kraken' }] };
  assert.equal(updateClickers(collision), collision);
});

it('persists ten listings and private backup, validates priced checkout without invented stock and preserves later edits', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'formlabb-clickers-'));
  const previous = { catalog: process.env.CATALOG_STORE, article: process.env.ARTICLE_STORE, stock: process.env.STOCK_STORE };
  const path = join(directory, 'catalog.json');
  process.env.CATALOG_STORE = path;
  process.env.ARTICLE_STORE = join(directory, 'articles.json');
  process.env.STOCK_STORE = join(directory, 'stock.json');
  resetCatalogCache(); resetStockCache();
  try {
    const prior = fixture();
    await writeFile(path, JSON.stringify(prior), 'utf8');
    const listings = (await publishedProducts()).filter(p => p.category === 'klickers');
    assert.equal(listings.length, 10);
    assert.equal(new Set(listings.map(p => p.articleNumber)).size, 10);
    const listing = listings[0]!;
    const initialLines = await parseOrderLines([{ productId: listing.id, quantity: 1, unitPrice: 1 }]);
    assert.equal(initialLines[0]?.unitPrice, 79);
    assert.equal(initialLines[0]?.madeToOrder, true);
    assert.equal(listings.filter(p => p.price === 79).length, 7);
    assert.deepEqual(listings.filter(p => p.price === 99).map(p => p.slug).sort(), ['klicker-drakogat','klicker-kraken','klicker-samurajen']);
    assert.ok(listings.every(p => p.stock === 0));
    assert.ok(JSON.parse(await readFile(path,'utf8')).appliedUpdates.includes(clickerPriceUpdateId));
    const backupPath = path + '.before-klickers-2026-12-26.json';
    assert.deepEqual(JSON.parse(await readFile(backupPath, 'utf8')), prior);
    const options = { categoryIds: prior.categories.map(c => c.id), materialIds: prior.materials.map(m => m.id) };
    const edited = await updateProduct(listing.id, parseProductInput({ ...listing, price: 99, tagline: 'Ny text från säljaren' }, options));
    assert.equal(edited.image?.url, listing.image?.url);
    const lines = await parseOrderLines([{ productId: listing.id, quantity: 1, unitPrice: 1 }]);
    assert.equal(lines[0]?.unitPrice, 99);
    assert.equal(lines[0]?.madeToOrder, true);
    await reserve(lines); assert.equal(await stockFor(listing.id), 0);
    await release(lines); assert.equal(await stockFor(listing.id), 0);
    resetCatalogCache();
    assert.equal((await allProducts()).find(product => product.id === listing.id)?.tagline, 'Ny text från säljaren');
    assert.equal((await allProducts()).find(product => product.id === listing.id)?.price, 99);
    await deleteProduct(listing.id);
    resetCatalogCache();
    assert.ok(!(await allProducts()).some(product => product.id === listing.id));
    assert.deepEqual(JSON.parse(await readFile(backupPath,'utf8')), prior);
    assert.ok(JSON.parse(await readFile(path,'utf8')).appliedUpdates.includes(clickerUpdateId));
  } finally {
    for (const [key, value] of [['CATALOG_STORE',previous.catalog], ['ARTICLE_STORE',previous.article], ['STOCK_STORE',previous.stock]] as const) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    resetCatalogCache(); resetStockCache();
    await rm(directory, { recursive:true, force:true });
  }
});
