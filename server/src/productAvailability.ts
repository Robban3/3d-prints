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
export const clickerSlugs = [
  'klicker-cyber-reactor', 'klicker-drakogat', 'klicker-turbo-piston', 'klicker-samurajen', 'klicker-pixel-ghost',
  'klicker-kraken', 'klicker-mini-arcade', 'klicker-meteor-core', 'klicker-astro-pod', 'klicker-espresso-shot',
] as const;
const clickerOrderSlugs = new Set<string>(clickerSlugs);
export const nameSignSlugs = [
  'namnskylt-silverlook-vardbricka', 'namnskylt-art-deco', 'namnskylt-arkitektonisk', 'namnskylt-organisk', 'namnskylt-fjall',
  'namnskylt-drake', 'namnskylt-futuristisk', 'namnskylt-sidenband', 'namnskylt-kugghjul', 'namnskylt-japansk',
] as const;
const nameSignQuoteSlugs = new Set<string>(nameSignSlugs);
export const otherSignSlugs = [
  'skylt-husnummer', 'skylt-valkommen', 'skylt-reception', 'skylt-oppet-stangt', 'skylt-wc',
  'skylt-vagvisare', 'skylt-reserverat', 'skylt-menystall', 'skylt-verkstad', 'skylt-hemma-bast',
] as const;
const otherSignQuoteSlugs = new Set<string>(otherSignSlugs);



type AvailabilityProduct = { category?: string; slug?: string; price?: number };

export function isMadeToOrderProduct(product: AvailabilityProduct): boolean {
  return ((product.category === 'nyar' && typeof product.slug === 'string' && newYearOrderSlugs.has(product.slug))
    || (product.category === 'kok' && product.slug === helixSlug)
    || (product.category === 'klickers' && typeof product.slug === 'string' && clickerOrderSlugs.has(product.slug)))
    && typeof product.price === 'number' && Number.isFinite(product.price) && product.price > 0;
}

/** Products in these categories otherwise require a custom quote. */
export function isQuoteOnlyProduct(product: AvailabilityProduct): boolean {
  return product.category === 'specialbestallningar' ||
    (typeof product.slug === 'string' && (nameSignQuoteSlugs.has(product.slug) || otherSignQuoteSlugs.has(product.slug))) ||
    ((product.slug === helixSlug || product.category === 'nyar' || (typeof product.slug === 'string' && clickerOrderSlugs.has(product.slug))) && !isMadeToOrderProduct(product));
}
