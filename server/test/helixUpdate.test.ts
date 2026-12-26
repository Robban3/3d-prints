import { nameSignUpdateId } from '../src/nameSignUpdate.ts';
import { clickerUpdateId } from '../src/clickerUpdate.ts';
import { strict as assert } from 'node:assert';
import { it } from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { categories, products } from '../src/data/products.ts';
import { materials, qualities } from '../src/data/materials.ts';
import { categoryUpdateId } from '../src/categoryUpdate.ts';
import { newYearBowlUpdateId } from '../src/newYearBowlUpdate.ts';
import { allProducts, deleteProduct, resetCatalogCache, updateProduct, publishedProducts } from '../src/catalog.ts';
import { updateHelix, helixProductId, helixUpdateId } from '../src/helixUpdate.ts';
import { helixSlug, isQuoteOnlyProduct, isMadeToOrderProduct } from '../src/productAvailability.ts';
import { parseOrderLines, ValidationError } from '../src/validation.ts';
import { parseProductInput } from '../src/catalogValidation.ts';
import { reserve, release, stockFor, resetStockCache } from '../src/stock.ts';

const fixture = () => ({
  products: [structuredClone({ ...products[0]!, price: 888, description: 'Säljarens egen beskrivning som aldrig får ersättas.' })],
  categories: structuredClone(categories),
  materials: structuredClone(materials),
  qualities: structuredClone(qualities),
  appliedUpdates: ['shop-ovriga-skyltar-2026-12-26', categoryUpdateId, nameSignUpdateId, clickerUpdateId, newYearBowlUpdateId, 'older-seller-update'],
});

it('adds only the approved Helix listing, with approved price and approximate production duration without invented stock or measurements', () => {
  const prior = fixture();
  const actual = updateHelix(prior);
  assert.equal(actual.products.length, prior.products.length + 1);
  assert.deepEqual(actual.products.slice(0, -1), prior.products);
  assert.equal(actual.categories, prior.categories);
  assert.equal(actual.materials, prior.materials);
  assert.equal(actual.qualities, prior.qualities);
  assert.deepEqual(actual.appliedUpdates, [...prior.appliedUpdates, helixUpdateId]);
  const helix = actual.products.at(-1)!;
  assert.equal(helix.id, helixProductId);
  assert.equal(helix.slug, helixSlug);
  assert.equal(helix.category, 'kok');
  assert.equal(helix.price, 599);
  assert.equal(helix.stock, 0);
  assert.equal(helix.specificationsPending, true);
  assert.equal(helix.printTimeHours, 72);
  assert.equal(helix.productionEstimated, true);
  assert.match(helix.productionNote ?? '', /tillverkarens uppgift/);
  assert.equal(helix.weightGrams, 0);
  assert.deepEqual(helix.dimensions, { width: 0, depth: 0, height: 0 });
  assert.equal(helix.published, true);
  assert.match(helix.description, /Ej avsedd för direktkontakt med livsmedel/);
  assert.match(helix.description, /foto av ett utskrivet exemplar, med digitalt bearbetad studiobakgrund/);
  assert.equal(helix.image?.id, '98bd6f0ed4e54a04988f1ff8e099be70');
  assert.ok(helix.image?.url.startsWith('/images/catalog-seed/'));
  assert.deepEqual(helix.galleryImages, [{
    id: 'ab43d6070eac4bda9c0f1f88b2d8bece',
    label: 'Originalfoto',
    fileName: 'helix-originalfoto.webp',
    url: '/images/catalog-seed/ab43d6070eac4bda9c0f1f88b2d8bece.webp',
  }]);
  assert.equal(isQuoteOnlyProduct(helix), false);
  assert.equal(isMadeToOrderProduct(helix), true);
  assert.equal(isQuoteOnlyProduct({ ...helix, price: 0 }), true);
  assert.equal(isQuoteOnlyProduct({ slug: 'brew-kaffedripp', category: 'kok', price: 129 }), false);
  assert.equal(isMadeToOrderProduct({ slug: 'nyar-midnight-flaskstall', category: 'nyar', price: 285 }), true);
  assert.equal(updateHelix(actual), actual);
  const options = { categoryIds: prior.categories.map(c => c.id), materialIds: prior.materials.map(m => m.id) };
  assert.equal(parseProductInput({ ...helix, price: '' }, options).price, 0);
  assert.equal(parseProductInput({ ...helix, price: 800 }, options).price, 800);
  const fields = parseProductInput(helix, options);
  assert.equal(fields.galleryImages?.[0]?.url, '/api/uploads/ab43d6070eac4bda9c0f1f88b2d8bece');
  assert.throws(() => parseProductInput({ ...helix, galleryImages: [{ ...helix.galleryImages![0], id: helix.image!.id }] }, options));
  assert.throws(() => parseProductInput({ ...helix, galleryImages: [{ ...helix.galleryImages![0], id: 'not-an-asset' }] }, options));
});

it('preserves existing Helix records and seller deletions; fails safely on missing prerequisites or id collision', () => {
  const prior = fixture();
  const existing = { ...prior, products: [...prior.products, { ...prior.products[0]!, id:'seller-created', slug: 'skalen-helix', name: 'Helix fruktskål', price: 777, stock: 5, published:false }] };
  const migrated = updateHelix(existing);
  assert.deepEqual(migrated.products, existing.products);
  assert.ok(migrated.appliedUpdates.includes(helixUpdateId));
  const removed = { ...migrated, products: prior.products };
  assert.equal(updateHelix(removed), removed);
  const noCategory = { ...prior, categories: prior.categories.filter(c => c.id !== 'kok') };
  assert.equal(updateHelix(noCategory), noCategory);
  const noMaterial = { ...prior, materials: prior.materials.filter(m => m.id !== 'pla') };
  assert.equal(updateHelix(noMaterial), noMaterial);
  const collision = { ...prior, products: [{ ...prior.products[0]!, id: helixProductId }] };
  assert.equal(updateHelix(collision), collision);
});

it('backs up the persisted original, publishes the listing, accepts direct made-to-order checkout without stock, and preserves changes and deletion', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'formlabb-helix-'));
  const previousCatalog = process.env.CATALOG_STORE;
  const previousArticle = process.env.ARTICLE_STORE;
  const previousStock = process.env.STOCK_STORE;
  const path = join(directory, 'catalog.json');
  process.env.CATALOG_STORE = path;
  process.env.ARTICLE_STORE = join(directory, 'articles.json');
  process.env.STOCK_STORE = join(directory, 'stock.json');
  resetCatalogCache();
  resetStockCache();
  try {
    const prior = fixture();
    await writeFile(path, JSON.stringify(prior), 'utf8');
    const listing = (await publishedProducts()).find(product => product.slug === helixSlug)!;
    assert.ok(listing.articleNumber?.startsWith('FL-P-'));
    assert.equal((await allProducts()).length, prior.products.length + 1);
    const lines = await parseOrderLines([{ productId: listing.id, quantity: 1, unitPrice: 1 }]);
    assert.equal(lines[0]?.unitPrice, 599);
    assert.equal(lines[0]?.madeToOrder, true);
    assert.equal(lines[0]?.productionSpecs?.printTimeHours, 72);
    assert.equal(lines[0]?.productionSpecs?.estimated, true);
    assert.equal(await stockFor(listing.id), 0);
    await reserve(lines);
    assert.equal(await stockFor(listing.id), 0);
    await release(lines);
    assert.equal(await stockFor(listing.id), 0);
    const backupPath = path + '.before-helix-fruktskal.json';
    assert.deepEqual(JSON.parse(await readFile(backupPath, 'utf8')), prior);
    const input = parseProductInput({ ...listing, tagline: 'Ny text från säljaren' }, {
      categoryIds: prior.categories.map(c => c.id), materialIds: prior.materials.map(m => m.id),
    });
    const edited = await updateProduct(listing.id, input);
    assert.equal(edited.image?.url, listing.image?.url);
    assert.deepEqual(edited.galleryImages, listing.galleryImages);
    resetCatalogCache();
    assert.equal((await allProducts()).find(product => product.id === listing.id)?.tagline, 'Ny text från säljaren');
    assert.equal((await allProducts()).find(product => product.id === listing.id)?.price, 599);
    assert.deepEqual((await allProducts()).find(product => product.id === listing.id)?.galleryImages, listing.galleryImages);
    await updateProduct(listing.id, { price: 0 });
    await assert.rejects(() => parseOrderLines([{ productId: listing.id, quantity: 1 }]), (error: unknown) =>
      error instanceof ValidationError && Object.values(error.fields).some(message => message.includes('via offert')));
    await deleteProduct(listing.id);
    resetCatalogCache();
    assert.ok(!(await allProducts()).some(product => product.slug === helixSlug));
    assert.deepEqual(JSON.parse(await readFile(backupPath,'utf8')), prior);
    assert.ok(JSON.parse(await readFile(path,'utf8')).appliedUpdates.includes(helixUpdateId));
  } finally {
    if (previousCatalog === undefined) delete process.env.CATALOG_STORE; else process.env.CATALOG_STORE = previousCatalog;
    if (previousArticle === undefined) delete process.env.ARTICLE_STORE; else process.env.ARTICLE_STORE = previousArticle;
    if (previousStock === undefined) delete process.env.STOCK_STORE; else process.env.STOCK_STORE = previousStock;
    resetCatalogCache();
    resetStockCache();
    await rm(directory, { recursive:true, force:true });
  }
});
