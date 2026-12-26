import { strict as assert } from 'node:assert';
import { it } from 'node:test';
import { updateSignHierarchy, categoryProductIds, signCategoryUpdateId } from '../src/signCategoryUpdate.ts';
import type { Category } from '../src/types.ts';

it('adds stable Skyltar parent/children once without changing existing products, custom description, or other records', () => {
  const products = [{ id: 'existing', category: 'namnbrickor-skyltar' }];
  const prior: { products: typeof products; categories: Category[]; appliedUpdates: string[] } = {
    products, categories: [{ id:'namnbrickor-skyltar', name:'Namnbrickor & skyltar', description:'Säljarens egen beskrivning' },
    { id:'annan', name:'Annan', description:'Behåll' }], appliedUpdates:['existing'] };
  const next = updateSignHierarchy(prior);
  assert.equal(next.products, products);
  assert.deepEqual(next.categories.find(c => c.id === 'namnbrickor-skyltar'), {id:'namnbrickor-skyltar', name:'Namnskyltar', description:'Säljarens egen beskrivning', parentId:'skyltar'});
  assert.equal(next.categories.find(c => c.id === 'ovriga-skyltar')?.parentId,'skyltar');
  assert.equal(next.categories.find(c => c.id === 'skyltar')?.parentId,undefined);
  assert.ok(next.appliedUpdates.includes(signCategoryUpdateId));
  assert.ok(next.appliedUpdates.includes('existing'));
  assert.deepEqual(next.categories.find(c => c.id === 'annan'), prior.categories[1]);
  assert.deepEqual([...categoryProductIds(next.categories,'skyltar')].sort(), ['namnbrickor-skyltar','ovriga-skyltar','skyltar']);
  assert.deepEqual([...categoryProductIds(next.categories,'ovriga-skyltar')], ['ovriga-skyltar']);
  const edited = { ...next, categories: next.categories.filter(c=>c.id !== 'ovriga-skyltar').map(c=>c.id==='skyltar'?{...c,name:'Säljarens skyltar'}:c) };
  assert.equal(updateSignHierarchy(edited), edited);
});
