import { nameSignSlugs, otherSignSlugs } from './productAvailability.ts';
import type { Product } from './types.ts';
export const signPriceUpdateId = 'shop-skyltar-priser-2026-12-26';
// Owner-approved standard product prices (SEK including VAT).
const namePrices = [99,149,149,119,149,199,149,149,179,179];
const otherPrices = [179,149,199,249,119,199,119,249,199,179];
const prices = new Map<string, number>([...nameSignSlugs.map((s,i) => [s,namePrices[i]!] as const), ...otherSignSlugs.map((s,i) => [s,otherPrices[i]!] as const)]);
export function updateSignPrices<T extends { products: Product[], appliedUpdates?: string[] }>(catalog: T): T {
  if (catalog.appliedUpdates?.includes(signPriceUpdateId)) return catalog;
  if (!catalog.products.some(p => prices.has(p.slug))) return catalog;
  const products = catalog.products.map(p => {
    const price = prices.get(p.slug);
    if (price === undefined || !['namnbrickor-skyltar','ovriga-skyltar'].includes(p.category)) return p;
    const standard = p.slug === 'namnskylt-silverlook-vardbricka' ? 'Namnbricka i standardformat, ca 8 cm bred.' : p.category === 'namnbrickor-skyltar' ? 'Standardformat, ca 15–18 cm brett.' : p.slug === 'skylt-menystall' ? 'Standardutförande för ett mindre menyblad.' : p.slug === 'skylt-vagvisare' ? 'Priset gäller en uppsättning med två skyltar i standardformat, ca 20–25 cm breda.' : p.slug === 'skylt-reserverat' ? 'Standardformat för bord, ca 15–18 cm brett.' : 'Standardformat, ca 20–25 cm brett.';
    // Keep details about the design and any limitations, but distinguish direct
    // standard ordering from quotes for special sizes or fittings.
    let description = p.description
      .replace('Skriv önskat namn eller annan text i beskrivningen när du begär offert, tillsammans med önskade mått. ', '')
      .replace('Slutliga material, form, färger, mått, pris och leveranstid bekräftas i offerten innan produktion.', 'Slutliga material, form, färger, mått och leveranstid bekräftas före produktion.')
      .replace('Skriv önskade mått, text, färger, användning och placering i offertförfrågan. ', '')
      .replace('Slutligt material, utförande, pris och leveranstid bekräftas i offerten innan produktion.', 'Slutligt material, utförande och leveranstid bekräftas före produktion.');
    if (!description.includes('Måtten är preliminära och bekräftas före produktion.')) description += ` ${standard} Ange önskad text i beställningen. För specialmått, annan färgsättning, särskilda fästen eller egna designer, begär offert innan beställning. Måtten är preliminära och bekräftas före produktion.`;
    return { ...p, price, description, highlights:p.highlights.map(h => h.replace('Text, mått och utförande bekräftas efter ditt önskemål', 'Välj egen text – standardformat, särskilda mått via offert').replace('Designvisualisering – pris och leveranstid meddelas i offerten','Designvisualisering – leveranstid bekräftas före produktion')) };
  });
  return { ...catalog, products, appliedUpdates:[...(catalog.appliedUpdates ?? []), signPriceUpdateId] };
}
