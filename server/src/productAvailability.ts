/** Only explicitly approved products may be bought as made-to-order. */
const newYearOrderSlugs = new Set([
  'nyar-midnight-flaskstall',
  'nyar-toast-glasstall',
  'nyar-art-deco-servettringar',
  'nyar-personlig-bordsplacering',
  'nyar-gatsby-glasunderlagg',
  'nyar-wave-skalahallare',
  'nyar-sunburst-flaskkylare',
  'nyar-art-deco-glasmarkorer',
  'nyar-gala-menystall',
  'nyar-venetian-nyarsskylt',
  'nyar-luna-vaggdekoration',
  'nyar-masquerade-servettringar',
  'nyar-ribbon-servettringar-2027',
  'nyar-sculpture-serveringsstall',
  'nyar-masquerade-fotokit',
  'nyar-artdeco-skal-2027',
]);
export const helixSlug = 'helix-fruktskal';

type AvailabilityProduct = { category?: string; slug?: string; price?: number };

export function isMadeToOrderProduct(product: AvailabilityProduct): boolean {
  return ((product.category === 'nyar' && typeof product.slug === 'string' && newYearOrderSlugs.has(product.slug))
    || (product.category === 'kok' && product.slug === helixSlug))
    && typeof product.price === 'number' && Number.isFinite(product.price) && product.price > 0;
}

/** Products in these categories otherwise require a custom quote. */
export function isQuoteOnlyProduct(product: AvailabilityProduct): boolean {
  return product.category === 'specialbestallningar' ||
    ((product.slug === helixSlug || product.category === 'nyar') && !isMadeToOrderProduct(product));
}
