import { isPersonalizedSign, signTextError } from '../lib/productAvailability';
import { Link } from 'react-router';
import { ProductImage } from '../components/ProductImage';
import { requiresPersonalName, ornamentNameError } from '../lib/ornamentName';
import { useCart } from '../lib/cart';
import { formatPrice } from '../lib/format';
import { fetchConfig } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { useAsync } from '../lib/useAsync';

export function CartPage() {
  const { items, subtotal, setQuantity, remove, clear } = useCart();
  const config = useAsync(() => fetchConfig(), []);
  const shippingConfig = config.data?.shipping ?? {
    fee: 59,
    freeThreshold: 699,
  };
  const shipping = subtotal >= shippingConfig.freeThreshold ? 0 : shippingConfig.fee;
  const requiresName = (item: typeof items[number]) => isPersonalizedSign(item.slug) ? Boolean(signTextError(item.personalization ?? '')) : requiresPersonalName(item.slug) && Boolean(ornamentNameError(item.personalization ?? ''));
  const missingNames = items.some(requiresName);
  const missingForFreeShipping = shippingConfig.freeThreshold - subtotal;
  const needsProduction = (item: typeof items[number]) => Boolean(item.madeToOrder || requiresPersonalName(item.slug) || item.personalization);
  const hasMadeToOrder = items.some(needsProduction);
  const hasNewYear = items.some(item => item.slug.startsWith('nyar-'));

  if (items.length === 0) {
    return (
      <>
        <PageHeader
          title="Varukorgen är tom"
          text="Sortimentet finns kvar – och vi printar lika gärna din egen fil."
        />
        <section className="section">
          <div className="container center">
            <div className="row" style={{ justifyContent: 'center' }}>
              <Link className="btn btn-lg" to="/produkter">
                Till produkterna
              </Link>
              <Link className="btn btn-ghost btn-lg" to="/egen-print">
                Beställ egen print
              </Link>
            </div>
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Varukorg"
        text={`${items.length} ${items.length === 1 ? 'produkt' : 'produkter'} i din varukorg.`}
        crumbs={[{ to: '/produkter', label: 'Produkter' }]}
      />
      <section className="section">
        <div className="container">
          <ol className="steps">
            <li className="current">Varukorg</li>
            <li>Uppgifter</li>
            <li>Bekräftelse</li>
          </ol>
          <div className="cart-layout">
            <div className="panel">
              {items.map((item) => (
                <div className="cart-item" key={item.key}>
                  <Link
                    to={`/produkter/${item.slug}`}
                    className="art"
                    aria-hidden="true"
                    tabIndex={-1}
                  >
                    <ProductImage product={{ name: item.name, art: item.art, image: item.image }} sizes="90px" />
                  </Link>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1rem' }}>
                      <Link to={`/produkter/${item.slug}`}>{item.name}</Link>
                    </h3>
                    <p className="dim" style={{ margin: '4px 0 8px', fontSize: '0.86rem' }}>
                      {item.color}
                      {item.sizeName ? ` · ${item.sizeName}` : ''} · {formatPrice(item.unitPrice)}
                      /st
                    </p>
                    <p className="dim">{needsProduction(item) ? 'Tillverkas eller anpassas efter beställning – leveranstid bekräftas före produktion.' : 'Lagervara – skickas normalt inom 1–3 arbetsdagar.'}</p>
                    {item.personalization && <p className="cart-personalization">{isPersonalizedSign(item.slug) || item.personalization.includes(' / ') ? 'Text' : 'Namn'}: <strong>{item.personalization}</strong></p>}
                    {requiresName(item) && <p className="notice"><Link to={`/produkter/${item.slug}`}>Välj text på {isPersonalizedSign(item.slug) ? 'skylten' : item.slug === 'julkula-med-namn' ? 'julkulan' : item.slug === 'nyar-personlig-bordsplacering' ? 'namnstället' : 'ornamentet'}</Link> och ersätt den här raden innan du går till kassan.</p>}
                    <div className="row">
                      <div className="qty">
                        <button
                          type="button"
                          aria-label="Minska antal"
                          onClick={() => setQuantity(item.key, item.quantity - 1)}
                        >
                          −
                        </button>
                        <span>{item.quantity}</span>
                        <button
                          type="button"
                          aria-label="Öka antal"
                          onClick={() => setQuantity(item.key, item.quantity + 1)}
                        >
                          +
                        </button>
                      </div>
                      <button type="button" className="btn-quiet" onClick={() => remove(item.key)}>
                        Ta bort
                      </button>
                    </div>
                  </div>
                  <strong>{formatPrice(item.unitPrice * item.quantity)}</strong>
                </div>
              ))}
              <div className="row" style={{ marginTop: 16 }}>
                <Link className="btn btn-ghost" to="/produkter">
                  Fortsätt handla
                </Link>
                <button type="button" className="btn-quiet" onClick={clear}>
                  Töm varukorgen
                </button>
              </div>
            </div>

            <aside className="panel sticky-panel">
              <h2>Sammanfattning</h2>
              <div className="summary-row">
                <span>Delsumma</span>
                <span>{formatPrice(subtotal)}</span>
              </div>
              <div className="summary-row">
                <span>Frakt</span>
                <span>{shipping === 0 ? 'Fri' : formatPrice(shipping)}</span>
              </div>
              <div className="summary-row total">
                <span>Totalt</span>
                <span>{formatPrice(subtotal + shipping)}</span>
              </div>
              <p className="dim" style={{ marginTop: 14 }}>
                Spårbar PostNord-frakt: normalt 1–4 vardagar inom Sverige efter avsändning, beroende på tjänst och postnummer. Helger och avvikelser kan påverka.
                {hasMadeToOrder && ' Har du beställningsvaror i varukorgen bekräftar vi leveranstiden för din order före produktion.'}
              </p>
              {hasNewYear && <p className="notice">Behöver du dina varor före nyår? Kontakta <a href="mailto:support@formlabb.se">support@formlabb.se</a> för besked innan du beställer. Leverans före nyår är inte garanterad.</p>}
              {missingForFreeShipping > 0 && (
                <p className="notice" style={{ marginTop: 14 }}>
                  Handla för {formatPrice(missingForFreeShipping)} till så bjuder vi på frakten.
                </p>
              )}
              {missingNames ? <p className="notice notice-error" role="alert">Välj text för de personliga produkterna innan du går till kassan.</p> : <Link className="btn btn-block btn-lg" to="/kassa" style={{ marginTop: 18 }}>
                Till kassan
              </Link>}
              <p className="dim" style={{ fontSize: '0.82rem', marginTop: 12, marginBottom: 0 }}>
                Alla priser inkl. moms · 30 dagars öppet köp för lagervaror
              </p>
            </aside>
          </div>
        </div>
      </section>
    </>
  );
}
