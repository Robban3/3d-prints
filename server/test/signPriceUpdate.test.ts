import { strict as assert } from 'node:assert';
import { it } from 'node:test';
import { updateSignPrices, signPriceUpdateId } from '../src/signPriceUpdate.ts';
import { updateNameSigns } from '../src/nameSignUpdate.ts';
import { updateOtherSigns } from '../src/otherSignUpdate.ts';
import { nameSignSlugs, otherSignSlugs, isMadeToOrderProduct, isQuoteOnlyProduct, signTextError } from '../src/productAvailability.ts';
import { categories, products } from '../src/data/products.ts';
import { materials } from '../src/data/materials.ts';

it('prices exactly the twenty approved standard signs and never changes other products or repeats a price update', () => {
  const otherCategory = {id:'ovriga-skyltar',name:'Övriga skyltar',description:'Skyltar'};
  const nameCategory = {id:'namnbrickor-skyltar',name:'Namnskyltar',description:'Namnskyltar'};
  const prior = { products:[structuredClone(products[0]!)], categories:[...categories.filter(c=>c.id!==otherCategory.id && c.id!==nameCategory.id),otherCategory,nameCategory], materials, appliedUpdates:[] as string[] };
  const seeded = updateOtherSigns(updateNameSigns(prior));
  const priced = updateSignPrices(seeded);
  assert.deepEqual(priced.products[0], prior.products[0]);
  const signs = priced.products.slice(1);
  assert.equal(signs.length,20);
  assert.deepEqual(signs.map(p=>p.slug),[...nameSignSlugs,...otherSignSlugs]);
  assert.deepEqual(signs.map(p=>p.price),[99,149,149,119,149,199,149,149,179,179,179,149,199,249,119,199,119,249,199,179]);
  assert.ok(signs.every(p=>p.stock===0 && isMadeToOrderProduct(p) && !isQuoteOnlyProduct(p) && p.specificationsPending && p.description.includes('Måtten är preliminära')));
  assert.ok(priced.appliedUpdates.includes(signPriceUpdateId));
  assert.equal(updateSignPrices(priced),priced);
  const after = {...priced,products:priced.products.map(p=>p.slug==='namnskylt-art-deco'?{...p,price:159}:p)};
  assert.equal(updateSignPrices(after),after);
});
it('accepts names, numbers and slash-separated sign text, rejects empty, markup and overlength',()=>{
  for(const s of ['Åsa','24B / Lindgatan','Entré → / Konferens ←','Öppet / Stängt']) assert.equal(signTextError(s),null);
  for(const s of ['','<script>','x'.repeat(49),'abc\u0000']) assert.ok(signTextError(s));
});
