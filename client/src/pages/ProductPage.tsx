import { isComingSoonProduct, isQuoteOnlyProduct, isMadeToOrderProduct, productInquiryPathFor, helixSlug, isPersonalizedSign, signTextError, normalizeSignText, SIGN_TEXT_MAX } from '../lib/productAvailability';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router';
import { ProductImage } from '../components/ProductImage';
import { ProductCard } from '../components/ProductCard';
import { Rating } from '../components/Rating';
import { Icon } from '../components/Icon';
import { fetchProduct, fetchConfig } from '../lib/api';
import { useAsync } from '../lib/useAsync';
import { useCart } from '../lib/cart';
import { formatHours, formatPrice } from '../lib/format';
import { selectedProductImage } from '../lib/productImage';
import { NameBaublePreview } from '../components/NameBaublePreview';
import { NameOrnamentPreview } from '../components/NameOrnamentPreview';
import { requiresPersonalName, normalizeOrnamentName, ornamentNameError, ornamentGreetingError, ORNAMENT_NAME_MAX_LENGTH } from '../lib/ornamentName';
import { productPrice } from '../lib/productPrice';
import { ProductPrice } from '../components/ProductPrice';
import './ProductPage.css';

export function ProductPage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const { add } = useCart();
  const { data, loading, error } = useAsync(() => fetchProduct(slug), [slug]);

  const product = data?.product;
  const config = useAsync(() => fetchConfig(), []);
  const shipping = config.data?.shipping;
  const buyActionsRef = useRef<HTMLDivElement>(null);
  const [buyActionsVisible, setBuyActionsVisible] = useState(false);
  const [galleryId, setGalleryId] = useState<string | null>(null);
  const [color, setColor] = useState('');
  const [sizeId, setSizeId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [personalization, setPersonalization] = useState('');
  const [secondLine, setSecondLine] = useState('jul');
  const [nameTouched, setNameTouched] = useState(false);
  useEffect(() => {
    if (!added) return;
    const timer = window.setTimeout(() => setAdded(false), 2500);
    return () => window.clearTimeout(timer);
  }, [added]);

  useEffect(() => {
    if (!product) return;
    setGalleryId(null);
    setColor(product.colors[0] ?? '');
    setSizeId(product.sizes?.[0]?.id ?? '');
    setQuantity(1);
    setAdded(false);
    setPersonalization(product.slug === 'var-forsta-jul' ? 'Vår första' : '');
    setSecondLine('jul');
    setNameTouched(false);
  }, [product]);

  useEffect(() => {
    setBuyActionsVisible(false);
    const actions = buyActionsRef.current;
    if (!actions || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setBuyActionsVisible((entry?.intersectionRatio ?? 0) >= 0.6),
      { threshold: 0.6, rootMargin: '0px 0px -90px 0px' });
    observer.observe(actions);
    return () => observer.disconnect();
  }, [product, loading]);

  if (loading)
    return (
      <div className="container section">
        <div className="skeleton" style={{ height: 420 }} />
      </div>
    );
  if (error || !product) {
    return (
      <div className="container section center">
        <h1>Produkten finns inte</h1>
        <p className="muted">{error ?? 'Kontrollera länken eller bläddra i sortimentet.'}</p>
        <Link className="btn" to="/produkter">
          Till produkterna
        </Link>
      </div>
    );
  }

  const comingSoon = isComingSoonProduct(product);
  const quoteOnly = isQuoteOnlyProduct(product);
  const madeToOrder = isMadeToOrderProduct(product);
  const size = product.sizes?.find((entry) => entry.id === sizeId) ?? product.sizes?.[0];
  const articleNumber = product.articles?.find(entry => entry.color === color && (entry.size ?? '') === (size?.id ?? ''))?.articleNumber ?? product.articleNumber;
  const unitPrice = productPrice(product, size?.priceDelta ?? 0).price;
  const image = selectedProductImage(product, color, sizeId);
  const gallery = product.galleryImages ?? [];
  const selectedPhoto = gallery.find(photo => photo.id === galleryId) ?? image;
  const primaryPhotoLabel = product.slug === helixSlug ? 'Studiobild' : 'Huvudbild';
  const dimensions = size?.dimensions ?? product.dimensions;
  const estimate = product.dimensionsEstimated ? 'Ca ' : '';
  const knownDimensions = [
    { label: 'Bredd', value: dimensions.width },
    { label: 'Djup', value: dimensions.depth },
    { label: 'Höjd', value: dimensions.height },
  ].filter(({ value }) => value > 0);
  const dimensionsText = knownDimensions.length === 3
    ? `${estimate}${dimensions.width} × ${dimensions.depth} × ${dimensions.height} mm`
    : quoteOnly && knownDimensions.length > 0
      ? knownDimensions.map(({ label, value }) => `${label}: ${estimate.toLowerCase()}${value} mm`).join(' · ')
      : 'Fastställs inför produktion';
  const weightGrams = size?.weightGrams ?? product.weightGrams;
  const printTimeHours = size?.printTimeHours ?? product.printTimeHours;
  const greeting = product.slug === 'var-forsta-jul';
  const bauble = product.slug === 'julkula-med-namn';
  const signature = product.slug === 'nyar-personlig-bordsplacering';
  const sign = isPersonalizedSign(product.slug);
  const personalized = requiresPersonalName(product.slug) || greeting || sign;
  const personalText = greeting ? `${normalizeOrnamentName(personalization)} / ${normalizeOrnamentName(secondLine)}` : sign ? normalizeSignText(personalization) : normalizeOrnamentName(personalization);
  const nameError = sign ? signTextError(personalization) : personalized ? greeting ? ornamentGreetingError(personalText) : ornamentNameError(personalization)?.replace('ornamentet', bauble ? 'julkulan' : signature ? 'namnstället' : 'ornamentet') ?? null : null;

  const maxQuantity = madeToOrder ? 99 : Math.max(1, Math.min(99, product.stock));
  const canBuy = !comingSoon && !quoteOnly && (madeToOrder || product.stock > 0);
  const hasOptions = personalized || product.colors.length > 1 || Boolean(product.sizes?.length);
  const deliveryNeedsConfirmation = madeToOrder || quoteOnly || personalized || product.specificationsPending || quantity > product.stock;
  const showProductionTime = (canBuy || quoteOnly) && deliveryNeedsConfirmation && Number.isFinite(printTimeHours) && printTimeHours > 0;
  const shippingText = shipping
    ? `Spårbar PostNord-frakt: ${formatPrice(shipping.fee)} · Fri frakt från ${formatPrice(shipping.freeThreshold)}. Normalt 1–4 vardagar efter avsändning inom Sverige, beroende på tjänst och postnummer.`
    : 'Spårbar PostNord-frakt. Frakt och totalsumma visas i varukorgen. Normalt 1–4 vardagar efter avsändning inom Sverige, beroende på tjänst och postnummer.';

  function jumpToOptions() {
    if (personalized && nameError) setNameTouched(true);
    const options = document.getElementById('produktval');
    const target = options?.querySelector<HTMLElement>(personalized ? '#ornament-name' : 'button[aria-pressed="true"], button[aria-pressed="false"]') ?? options;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: 'center', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }

  function addToCart(goToCart: boolean) {
    if (!product || comingSoon || quoteOnly || (!madeToOrder && product.stock <= 0)) return;
    if (nameError) { setNameTouched(true); document.getElementById('ornament-name')?.focus(); return; }
    add({
      productId: product.id,
      ...(madeToOrder ? { madeToOrder: true } : {}),
      slug: product.slug,
      name: product.name,
      unitPrice,
      quantity,
      color,
      size: size?.id,
      sizeName: size?.name,
      art: product.art,
      image,
      ...(personalized ? { personalization: personalText } : {}),
    });
    if (goToCart) navigate('/varukorg');
    else {
      setAdded(true);
    }
  }

  return (
    <section className={`section product-shopping-page${canBuy ? ' has-mobile-purchase' : ''}`}>
      <div className="container">
        <nav className="breadcrumbs" aria-label="Brödsmulor">
          <Link to="/">Start</Link> / <Link to="/produkter">Produkter</Link> / {product.name}
        </nav>

        <div className="product-layout product-shopping-layout">
          <div className="stack product-media">
            <div className="product-hero-art">
              <ProductImage product={{ ...product, image: selectedPhoto }} priority sizes="(max-width: 900px) 100vw, 50vw" />
              {image && gallery.length > 0 && <div className="product-gallery" aria-label="Produktbilder">
                {[{ ...image, label: primaryPhotoLabel }, ...gallery].map((photo, index) => (
                  <button key={photo.id} type="button" className="product-gallery-choice" aria-pressed={selectedPhoto?.id === photo.id} onClick={() => setGalleryId(index === 0 ? null : photo.id)}>
                    <ProductImage product={{ ...product, name: '', image: photo }} sizes="88px" />
                    <span>{photo.label}</span>
                  </button>
                ))}
              </div>}
            </div>
            {image?.fileName.endsWith('-visualisering.webp') && <p className="dim" style={{ fontSize: '.8rem', margin: 0 }}>Illustrativ produktbild. Dekoration och tillbehör ingår bara när det anges i beskrivningen.</p>}
            <div className="panel panel-tight product-specs">
              <h3>Specifikation</h3>
              <table className="spec-table">
                <tbody>
                  <tr>
                    <th>Material</th>
                    <td>
                      {(comingSoon || ((quoteOnly || madeToOrder) && product.specificationsPending)) ? 'Fastställs inför produktion' : `${product.material.toUpperCase()} ${product.finish}`}
                    </td>
                  </tr>
                  <tr>
                    <th>Mått (B×D×H)</th>
                    <td>
                      {dimensionsText}
                    </td>
                  </tr>
                  <tr>
                    <th>Vikt</th>
                    <td>{weightGrams <= 0 ? 'Fastställs inför produktion' : `${product.productionEstimated ? 'Ca ' : ''}${weightGrams} g`}</td>
                  </tr>
                  <tr>
                    <th>Printtid</th>
                    <td>{printTimeHours <= 0 ? 'Fastställs inför produktion' : `${product.productionEstimated ? 'Ca ' : ''}${formatHours(printTimeHours)}`}</td>
                  </tr>
                  <tr>
                    <th>Lagerstatus</th>
                    <td>{comingSoon ? 'Kommande' : madeToOrder ? 'Tillverkas efter beställning' : quoteOnly ? 'Tillverkas på förfrågan' : `${product.stock} st i lager`}</td>
                  </tr>
                </tbody>
              </table>
              {product.dimensionsNote && <p className="field-hint">{product.dimensionsNote}</p>}
              {product.dimensionsEstimated && <p className="field-hint">Preliminära designmått – bekräftas vid provprintning.</p>}
              {product.productionEstimated && <p className="field-hint">{product.productionNote?.startsWith('Kontrollslicad ') ? 'Vikt och printtid är beräknade i skrivarprogrammet, inte uppmätta vid provutskrift.' : 'Vikt och printtid är preliminära uppskattningar, inte uppmätta eller beräknade i skrivarprogrammet.'} {product.productionNote}</p>}
            </div>
          </div>

          <div className="stack product-details" style={{ gap: 22 }}>
            <div className="product-heading">
              <div className="row">
                <span className="badge badge-accent">
                  {comingSoon || madeToOrder ? 'Beställningsvara' : (quoteOnly && product.specificationsPending) ? 'Specialbeställning' : `${product.material.toUpperCase()} ${product.finish}`}
                </span>
                {product.reviewCount > 0 && <Rating value={product.rating} count={product.reviewCount} />}
              </div>
              <h1 className="product-title" style={{ marginTop: 14 }}>
                {product.name}
              </h1>
              {articleNumber && <p className="dim">Artikelnummer: <strong>{articleNumber}</strong></p>}
              <p className="muted product-tagline">{product.tagline}</p>
              <div className="product-top-price">
                {quoteOnly ? <strong className="price">{product.price > 0 ? formatPrice(product.price) : 'Pris på förfrågan'}</strong>
                  : comingSoon ? <strong className="price">{formatPrice(unitPrice)}</strong>
                  : <ProductPrice product={product} delta={size?.priceDelta ?? 0} />}
                {!quoteOnly && !comingSoon && <span className="field-hint">per styck · inkl. moms</span>}
              </div>
              <div className="product-delivery" aria-label="Leveransinformation">
                <Icon name="truck" size={20} />
                <div>
                  <strong>{comingSoon ? 'Kommande – kan inte beställas ännu' : quoteOnly ? 'Tillverkas på förfrågan' : !canBuy ? 'Tillfälligt slut' : deliveryNeedsConfirmation ? 'Tillverkas efter bekräftelse' : 'Lagerförd vara: skickas normalt inom 1–3 arbetsdagar'}</strong>
                  {comingSoon ? <p>Leveranstid meddelas vid förfrågan.</p> : (deliveryNeedsConfirmation || !canBuy) ? <p>Vi bekräftar leveranstid {quoteOnly || !canBuy ? 'vid förfrågan' : 'innan produktionen startar'}.{product.category === 'nyar' ? ' Leverans före nyår kan inte garanteras.' : ''}</p> : null}
                  {showProductionTime && <p>{product.slug === helixSlug ? 'Uppskattad maskintid enligt tillverkaren' : 'Beräknad maskintid'}: ca {formatHours(printTimeHours * quantity)} {quantity === 1 ? 'per exemplar' : 'för valt antal'} – inte total leveranstid.</p>}
                  {!comingSoon && <p className="field-hint">{quoteOnly ? 'Frakt meddelas i offerten. Normalt 1–4 vardagar efter avsändning inom Sverige, beroende på tjänst och postnummer.' : shippingText} Helger och avvikelser kan påverka.</p>}
                </div>
              </div>
            </div>

            {comingSoon ? null : quoteOnly ? (
              <div className="panel stack product-purchase">
                <p>{product.price > 0 ? 'Kontakta oss för att beställa och få besked om leveranstid.' : 'Kontakta oss för pris och leveranstid innan du beställer.'}</p>
                <div><Link className="btn" to={productInquiryPathFor(product, size?.id)}>Begär offert</Link></div>
              </div>
            ) : <>
            <div className="panel product-purchase" id="produktval" tabIndex={-1}>
              <div className="stack" style={{ gap: 20 }}>
                {productPrice(product, size?.priceDelta ?? 0).sale && <span className="badge">Fyndhörnan · −{product.discountPercent} %</span>}
                {madeToOrder && <p className="notice">{product.slug === helixSlug ? 'Produktbild baserad på foto av utskrivet exemplar, med digital studiobakgrund.' : 'Produktbilden är en designvisualisering.'} Slutliga specifikationer bekräftas före produktion.</p>}
                {personalized && (
                  <div className="ornament-name-field">
                    <label className="field-label" htmlFor="ornament-name">{sign ? 'Önskad text på skylten' : greeting ? 'Text på övre raden' : bauble ? 'Namn på julkulan' : signature ? 'Namn på namnstället' : 'Namn på ornamentet'}</label>
                    <input id="ornament-name" className="input" type="text" value={personalization}
                      maxLength={sign ? SIGN_TEXT_MAX : ORNAMENT_NAME_MAX_LENGTH} placeholder={sign ? 'Till exempel 24B / Lindgatan' : greeting ? 'Vår första' : 'Till exempel Emma'}
                      autoComplete="off" spellCheck={false} required
                      aria-invalid={nameTouched && Boolean(nameError)}
                      aria-describedby={nameTouched && nameError ? 'ornament-name-error' : 'ornament-name-hint'}
                      onBlur={() => setNameTouched(true)}
                      onChange={event => { setPersonalization(event.target.value); setAdded(false); }} />
                    {greeting && <div style={{ marginTop: 12 }}><label className="field-label" htmlFor="ornament-second-line">Text på nedre raden</label>
                      <input id="ornament-second-line" className="input" type="text" value={secondLine} maxLength={ORNAMENT_NAME_MAX_LENGTH}
                        autoComplete="off" spellCheck={false} required placeholder="jul"
                        onBlur={() => setNameTouched(true)} onChange={event => { setSecondLine(event.target.value); setAdded(false); }} /></div>}
                    <p id="ornament-name-hint" className="field-hint">{sign ? 'Ange texten så som den ska stå (separera rader med /).' : signature ? 'Ange önskat namn.' : 'Förhandsvisningen uppdateras när du skriver.'} Högst {sign ? SIGN_TEXT_MAX : ORNAMENT_NAME_MAX_LENGTH} tecken{greeting ? ' per rad' : ''}.{(bauble || signature) && ' Lägg varje önskat namn i varukorgen separat.'}</p>
                    {sign && <p className="field-hint">För specialmått eller annan utformning: <Link to="/designa-skylt">Designa egen skylt</Link> eller <Link to={productInquiryPathFor(product)}>begär offert</Link>.</p>}
                    {nameTouched && nameError && <p id="ornament-name-error" className="field-error" role="alert">{nameError}</p>}
                    {sign || signature ? null : bauble ? <NameBaublePreview name={personalization} withYear={size?.id === 'med-artal' || size?.id === 'med-artal-med-malarpaket'} /> : <NameOrnamentPreview name={personalization} secondLine={greeting ? secondLine : undefined} />}
                  </div>
                )}
                {product.colors.length > 1 && <div>
                  <span className="field-label">Färg</span>
                  <div className="swatches" style={{ marginTop: 8 }}>
                    {product.colors.map((entry) => (
                      <button
                        key={entry}
                        type="button"
                        className="swatch"
                        aria-pressed={color === entry}
                        onClick={() => setColor(entry)}
                      >
                        {entry}
                      </button>
                    ))}
                  </div>
                </div>}

                {product.sizes && product.sizes.length > 0 && (
                  <div>
                    <span className="field-label">{product.optionLabel || 'Storlek'}</span>
                    <div className="option-cards" style={{ marginTop: 8 }}>
                      {product.sizes.map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          className="option-card"
                          aria-pressed={sizeId === entry.id}
                          onClick={() => setSizeId(entry.id)}
                        >
                          <strong>{entry.name}</strong>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="spread">
                  <div className="product-quantity-field">
                    <span className="field-label">Antal</span>
                    <div className="qty">
                      <button
                        type="button"
                        onClick={() => setQuantity((n) => Math.max(1, n - 1))}
                        aria-label="Minska antal"
                        disabled={quantity <= 1}
                      >
                        −
                      </button>
                      <span>{quantity}</span>
                      <button
                        type="button"
                        onClick={() => setQuantity((n) => Math.min(maxQuantity, n + 1))}
                        disabled={quantity >= maxQuantity}
                        aria-label="Öka antal"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <div className="center">
                    <span className="field-label">Totalt</span>
                    <div className="price" style={{ fontSize: '1.6rem' }}>
                      {formatPrice(unitPrice * quantity)}
                    </div>
                  </div>
                </div>

                <div className="row product-buy-actions" ref={buyActionsRef}>
                  <button type="button" className="btn btn-lg" disabled={!madeToOrder && product.stock <= 0} onClick={() => addToCart(false)}>
                    <Icon name="bag" size={20} />
                    Lägg i varukorg
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-lg"
                    onClick={() => addToCart(true)}
                    disabled={!madeToOrder && product.stock <= 0}
                  >
                    Köp nu
                  </button>
                </div>
                {added && <p className="notice notice-success">Tillagd i varukorgen.</p>}

              </div>
            </div>

            <div className="panel panel-tight product-customize">
              <h3>Vill du ha den annorlunda?</h3>
              <p className="muted" style={{ marginBottom: 12 }}>
                Vi ändrar gärna mått, färg eller detaljer på våra egna modeller – eller printar din
                egen fil från grunden.
              </p>
              <Link className="btn btn-ghost" to={productInquiryPathFor(product, size?.id)}>
                Beställ en egen variant
              </Link>
            </div>
            </>}
            <div className="product-description stack">
              <h2>Om produkten</h2>
              <p>{product.description}</p>
              {product.highlights.length > 0 && <ul className="tick-list">
                {product.highlights.map((highlight) => <li key={highlight}>{highlight}</li>)}
              </ul>}
            </div>
          </div>
        </div>

        {data.related.length > 0 && (
          <div style={{ marginTop: 64 }}>
            <h2>Liknande produkter</h2>
            <div className="product-grid" style={{ marginTop: 22 }}>
              {data.related.map((entry) => (
                <ProductCard key={entry.id} product={entry} />
              ))}
            </div>
          </div>
        )}
      </div>
      {canBuy && !buyActionsVisible && (
        <aside className="product-mobile-purchase" aria-label="Fast köpmeny">
          <div className="product-mobile-purchase-price">
            <strong>{formatPrice(unitPrice * quantity)}</strong>
            <span>{quantity > 1 ? `Totalt för ${quantity} st` : 'Inkl. moms'}</span>
          </div>
          <button type="button" className="btn" aria-label={hasOptions ? (personalized ? 'Välj personlig text och köp' : 'Välj alternativ och köp') : 'Köp nu via fast köpknapp'}
            aria-controls={hasOptions ? 'produktval' : undefined}
            onClick={() => hasOptions ? jumpToOptions() : addToCart(true)}>
            {hasOptions ? (personalized ? 'Anpassa och köp' : 'Välj alternativ') : 'Köp nu'}
          </button>
        </aside>
      )}
    </section>
  );
}
