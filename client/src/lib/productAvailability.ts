import type { Product } from '../types';

// This unreleased model is a storefront preview, not a preorder.
export function isComingSoonProduct(product: Pick<Product, 'slug'>): boolean {
  return product.slug === 'bergstemplet-dekorskulptur';
}

export { isQuoteOnlyProduct, isMadeToOrderProduct, helixSlug, nameSignSlugs, otherSignSlugs, isPersonalizedSign, normalizeSignText, signTextError, SIGN_TEXT_MAX } from '../../../server/src/productAvailability';
export const productInquiryPath = '/egen-print?offert=1';

/** Bygg en offertlänk som behåller den valda produktens identitet. */
export function productInquiryPathFor(product: Pick<Product, 'slug'>, sizeId?: string): string {
  const params = new URLSearchParams({ offert: '1', produkt: product.slug });
  if (sizeId) params.set('storlek', sizeId);
  return '/egen-print?' + params.toString();
}
