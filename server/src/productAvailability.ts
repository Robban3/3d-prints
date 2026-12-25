/** Products in this category can only be ordered via a custom quote. */
export function isQuoteOnlyProduct(product: { category?: string }): boolean {
  return product.category === 'specialbestallningar' || product.category === 'nyar';
}
