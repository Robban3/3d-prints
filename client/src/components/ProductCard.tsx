import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ProductImage } from './ProductImage';
import { Icon } from './Icon';
import { selectedProductImage } from '../lib/productImage';
import { requiresPersonalName } from '../lib/ornamentName';
import { useCart } from '../lib/cart';
import type { Product } from '../types';
import { formatPrice } from '../lib/format';
import { productPrice } from '../lib/productPrice';
import { ProductPrice } from './ProductPrice';
import { isComingSoonProduct, isQuoteOnlyProduct, isMadeToOrderProduct, productInquiryPathFor, isPersonalizedSign } from '../lib/productAvailability';

export function ProductCard({ product }: { product: Product }) {
  const { add } = useCart();
  const navigate = useNavigate();
  const madeToOrder = isMadeToOrderProduct(product);
  const comingSoon = isComingSoonProduct(product);
  const quoteOnly = isQuoteOnlyProduct(product);
  const [added, setAdded] = useState(false);
  useEffect(() => {
    if (!added) return;
    const timer = window.setTimeout(() => setAdded(false), 1600);
    return () => window.clearTimeout(timer);
  }, [added]);

  function quickAdd(buyNow = false) {
    if (comingSoon || quoteOnly || (requiresPersonalName(product.slug) || isPersonalizedSign(product.slug)) || product.slug === 'var-forsta-jul') return;
    // Snabbköpet lägger till standardvarianten; färg och storlek ändras på produktsidan.
    add({
      productId: product.id,
      ...(madeToOrder ? { madeToOrder: true } : {}),
      slug: product.slug,
      name: product.name,
      unitPrice: productPrice(product, product.sizes?.[0]?.priceDelta ?? 0).price,
      quantity: 1,
      color: product.colors[0] ?? '',
      size: product.sizes?.[0]?.id,
      sizeName: product.sizes?.[0]?.name,
      art: product.art,
      image: selectedProductImage(product),
    });
    if (buyNow) navigate('/varukorg'); else setAdded(true);
  }

  return (
    <article className="product-card">
      <Link to={`/produkter/${product.slug}`} className="art" tabIndex={-1} aria-hidden="true">
        <ProductImage product={{ ...product, image: selectedProductImage(product) }} />
        {!quoteOnly && productPrice(product).sale && <span className="flag sale-flag">−{product.discountPercent} %</span>}
        {!comingSoon && !quoteOnly && !madeToOrder && product.stock > 0 && product.stock <= 20 && <span className="flag flag-warn">Få kvar</span>}
        {!comingSoon && !quoteOnly && !madeToOrder && product.stock <= 0 && product.specificationsPending && <span className="flag">Kommer snart</span>}
      </Link>
      <div className="body">
        <h3>
          <Link to={`/produkter/${product.slug}`}>{product.name}</Link>
        </h3>
        <p className="sub">
          {comingSoon ? 'Beställningsvara · Kommande' : madeToOrder ? 'Beställningsvara' : (quoteOnly && product.specificationsPending) ? 'Specialbeställning' : `${product.material.toUpperCase()} ${product.finish}`}
        </p>
        <div className="price-row">
          {quoteOnly ? (
            <div className="stack" style={{ gap: 5 }}>
              <span className="price">{product.price > 0 ? formatPrice(product.price) : 'Pris på förfrågan'}</span>
              <Link to={productInquiryPathFor(product)} aria-label={`Begär offert för ${product.name}`}>Begär offert →</Link>
            </div>
          ) : <ProductPrice product={product} delta={product.sizes?.[0]?.priceDelta ?? 0} />}
          {madeToOrder ? ((requiresPersonalName(product.slug) || isPersonalizedSign(product.slug)) ? <Link className="btn nyar-buy" to={`/produkter/${product.slug}`}>Köp nu</Link> : <button type="button" className="btn nyar-buy" onClick={() => quickAdd(true)}>Köp nu</button>) : !comingSoon && !quoteOnly && (((requiresPersonalName(product.slug) || isPersonalizedSign(product.slug)) || product.slug === 'var-forsta-jul') ? (
            <Link className="add-btn" to={`/produkter/${product.slug}`} aria-label={`Välj personlig text till ${product.name}`}>
              <Icon name="bag" size={17} />
            </Link>
          ) : <button
            type="button"
            className={added ? 'add-btn done' : 'add-btn'}
            onClick={() => quickAdd()}
            disabled={product.stock <= 0}
            aria-label={`Lägg ${product.name} i varukorgen`}
          >
            <Icon name="bag" size={17} />
          </button>)}
        </div>
      </div>
    </article>
  );
}
