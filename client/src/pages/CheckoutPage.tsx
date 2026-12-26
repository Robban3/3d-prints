import { isPersonalizedSign, signTextError } from '../lib/productAvailability';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { CustomerForm } from '../components/CustomerForm';
import { requiresPersonalName, ornamentNameError } from '../lib/ornamentName';
import { useCart } from '../lib/cart';
import { ApiError, createPaymentSession, fetchConfig, placeOrder } from '../lib/api';
import { KlarnaPayment } from '../components/KlarnaPayment';
import { loadKlarna, authorize } from '../lib/klarna';
import { useAsync } from '../lib/useAsync';
import { formatPrice } from '../lib/format';
import { PageHeader } from '../components/PageHeader';
import type { CustomerDetails, PaymentSession, ShopOrder } from '../types';

const emptyCustomer: CustomerDetails = {
  name: '',
  email: '',
  phone: '',
  address: '',
  postalCode: '',
  city: '',
  note: '',
};

export function CheckoutPage() {
  const { items, subtotal, clear } = useCart();
  const navigate = useNavigate();
  const config = useAsync(() => fetchConfig(), []);
  const shippingConfig = config.data?.shipping ?? {
    fee: 59,
    freeThreshold: 699,
  };
  const shipping = subtotal >= shippingConfig.freeThreshold ? 0 : shippingConfig.fee;
  const hasNewYear = items.some(item => item.slug.startsWith('nyar-'));
  const hasPersonalized = items.some(item => requiresPersonalName(item.slug) || item.personalization);

  const [customer, setCustomer] = useState<CustomerDetails>(emptyCustomer);
  const [session, setSession] = useState<PaymentSession | null>(null);
  const [summary, setSummary] = useState<Pick<ShopOrder, 'lines' | 'subtotal' | 'shipping' | 'total'> | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [sessionCartKey, setSessionCartKey] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Beloppet i Klarnas widget måste följa varukorgen, så sessionen görs om när
  // innehållet ändras.
  const missingNames = items.some(item => isPersonalizedSign(item.slug) ? Boolean(signTextError(item.personalization ?? '')) : requiresPersonalName(item.slug) && Boolean(ornamentNameError(item.personalization ?? '')));
  const cartKey = items.map((item) => `${item.key}x${item.quantity}`).join('|');
  useEffect(() => {
    if (items.length === 0 || missingNames) return;
    let active = true;
    setSessionLoading(true);
    setSession(null);
    setSummary(null);
    createPaymentSession({
      type: 'shop',
      lines: items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        color: item.color,
        size: item.size,
        personalization: item.personalization,
      })),
    })
      .then((result) => {
        if (!active) return;
        setSession(result.session);
        setSessionCartKey(cartKey);
        setSummary(result.summary ?? null);
        setSessionError(null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setSession(null);
        setSessionError(
          error instanceof ApiError
            ? error.message
            : 'Betalningen kunde inte förberedas. Försök igen om en stund.',
        );
      })
      .finally(() => {
        if (active) setSessionLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartKey, refresh, missingNames]);

  if (missingNames) {
    return <><PageHeader title={items.some(item=>isPersonalizedSign(item.slug)) ? "Välj personlig text först" : "Välj namn först"} text={items.some(item=>isPersonalizedSign(item.slug)) ? "En personlig produkt saknar giltig text." : "En personlig produkt saknar ett giltigt namn."} /><section className="section"><div className="container center"><Link className="btn btn-lg" to="/varukorg">Tillbaka till varukorgen</Link></div></section></>;
  }

  if (items.length === 0) {
    return (
      <>
        <PageHeader title="Kassan är tom" text="Lägg till något i varukorgen först." />
        <section className="section">
          <div className="container center">
            <Link className="btn btn-lg" to="/produkter">
              Till produkterna
            </Link>
          </div>
        </section>
      </>
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting || sessionLoading || !session || !summary || sessionCartKey !== cartKey) return;
    setSubmitting(true);
    setSubmitError(null);
    setErrors({});
    try {
      let authorizationToken: string | undefined;
      if (session && !session.test) {
        // Kunden godkänner betalningen i Klarnas widget innan ordern skapas.
        const payments = await loadKlarna();
        authorizationToken = await authorize(
          payments,
          session.paymentMethodCategories[0]?.identifier,
          {
            billing_address: {
              given_name: customer.name.split(' ')[0],
              family_name: customer.name.split(' ').slice(1).join(' '),
              email: customer.email,
              street_address: customer.address,
              postal_code: customer.postalCode,
              city: customer.city,
              phone: customer.phone,
              country: 'SE',
            },
          },
        );
      }

      const result = await placeOrder({
        expectedTotal: summary.total,
        customer,
        lines: items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          color: item.color,
          size: item.size,
          personalization: item.personalization,
        })),
        authorizationToken,
      });
      clear();
      navigate(`/order/${result.order.id}#access=${result.accessToken}`);
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 409) setRefresh(value => value + 1);
        setErrors(error.fields);
        // Lagerfel hör inte till något fält i formuläret och visas därför samlat.
        const stockMessages = Object.entries(error.fields)
          .filter(([field]) => field.startsWith('stock.'))
          .map(([, message]) => message);
        setSubmitError(stockMessages.length > 0 ? stockMessages.join(' ') : error.message);
      } else {
        setSubmitError(
          error instanceof Error ? error.message : 'Beställningen gick inte igenom. Försök igen.',
        );
      }
      setSubmitting(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Kassa"
        text="Fyll i leveransuppgifterna och kontrollera den aktuella ordersumman."
        crumbs={[{ to: '/varukorg', label: 'Varukorg' }]}
      />
      <section className="section">
        <div className="container">
          <ol className="steps">
            <li className="done">Varukorg</li>
            <li className="current">Uppgifter</li>
            <li>Bekräftelse</li>
          </ol>

          <form className="cart-layout" onSubmit={submit} noValidate>
            <div className="stack" style={{ gap: 22 }}>
              <div className="panel">
                <h2>Leveransuppgifter</h2>
                <CustomerForm
                  value={customer}
                  errors={errors}
                  onChange={(update) => setCustomer((current) => ({ ...current, ...update }))}
                  noteLabel="Meddelande till verkstaden (valfritt)"
                  notePlaceholder="Portkod, önskat leveransdatum eller en hälsning om det är en present."
                />
              </div>
              <KlarnaPayment session={session} loading={sessionLoading} error={sessionError} />
            </div>

            <aside className="panel sticky-panel">
              <h2>Din order</h2>
              {(hasPersonalized || (summary?.lines ?? items).some(item => item.madeToOrder)) && <p className="notice">Innehåller varor som tillverkas eller anpassas efter beställning. Leveranstid och slutliga specifikationer bekräftas innan produktionen startar.</p>}
              {(summary?.lines ?? items).map((item, index) => (
                <div className="summary-row" key={index}>
                  <span>
                    {item.quantity} × {item.name}
                    <br />
                    <span className="dim" style={{ fontSize: '0.82rem' }}>
                      {item.color}
                      {item.size ? ` · ${item.size}` : ''}
                      {item.personalization && <><br />{(('slug' in item && isPersonalizedSign(item.slug)) || item.productId.startsWith('p-skylt-') || item.productId.startsWith('p-namnskylt-') || item.personalization.includes(' / ')) ? 'Text' : 'Namn'}: <strong>{item.personalization}</strong></>}
                    </span>
                  </span>
                  <span>{formatPrice(item.unitPrice * item.quantity)}</span>
                </div>
              ))}
              <div className="summary-row">
                <span>Frakt</span>
                <span>{(summary?.shipping ?? shipping) === 0 ? 'Fri' : formatPrice(summary?.shipping ?? shipping)}</span>
              </div>
              <div className="summary-row total">
                <span>{session?.sandbox ? 'Testsumma' : session?.test ? 'Ordersumma' : 'Att betala'}</span>
                <span>{formatPrice(summary?.total ?? subtotal + shipping)}</span>
              </div>

              <p className="dim">
                {(hasPersonalized || (summary?.lines ?? items).some(item => item.madeToOrder))
                  ? 'Leveranstiden för din order bekräftas före produktion.'
                  : 'Lagervaror skickas normalt inom 1–3 arbetsdagar.'}
                {' '}Spårbar PostNord-frakt: normalt 1–4 vardagar efter avsändning inom Sverige, beroende på tjänst och postnummer. Helger och avvikelser kan påverka.
              </p>
              {hasNewYear && <p className="notice">Leverans före nyår är inte garanterad. Kontakta <a href="mailto:support@formlabb.se">support@formlabb.se</a> om du behöver besked före beställningen.</p>}
              {session?.sandbox ? <p className="notice">Detta är en testbetalning, inte en riktig debitering.</p> : session?.test && <p className="notice">Ingen betalning tas ut i kassan. Vi kontaktar dig om betalning när ordern har bekräftats.</p>}
              <p className="dim">Som konsument har du normalt 14 dagars ångerrätt från det att du tog emot varan. Se <Link to="/angra-kop" target="_blank" rel="noopener">Ångra köp och villkor för ångerrätt</Link>.</p>

              {submitError && (
                <p className="notice notice-error" style={{ marginTop: 16 }}>
                  {submitError}
                </p>
              )}

              <button
                type="submit"
                className="btn btn-block btn-lg"
                style={{ marginTop: 18 }}
                disabled={submitting || sessionLoading || !session || !summary || sessionCartKey !== cartKey}
              >
                {submitting ? 'Skickar…' : 'Slutför beställning'}
              </button>
              <Link className="btn btn-quiet btn-block" to="/varukorg" style={{ marginTop: 8 }}>
                Tillbaka till varukorgen
              </Link>
            </aside>
          </form>
        </div>
      </section>
    </>
  );
}
