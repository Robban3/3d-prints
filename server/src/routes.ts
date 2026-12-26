import { Router } from 'express';
import { categoryProductIds } from './signCategoryUpdate.ts';
import { orderAccessToken, validOrderAccess } from './orderAccess.ts';
import { publicOrder } from './production.ts';
import { customArticle, customModelIdentity } from './articles.ts';
import { readAppearance } from './appearance.ts';
import {
  allCategories,
  allMaterials,
  allQualities,
  findProductBySlug,
  publishedProducts,
} from './catalog.ts';

import { QUOTE_LIMITS, quoteFor } from './pricing.ts';
import { FREE_SHIPPING_THRESHOLD, SHIPPING_FEE, shippingFor } from './shipping.ts';
import { findOrder, generateOrderNumber, listOrders, saveOrder, updateOrder } from './store.ts';
import { ALLOWED_EXTENSIONS, MAX_UPLOAD_BYTES, claimUpload, releaseUpload, readMeta } from './uploads.ts';
import { pathParam } from './http.ts';
import { release, reserve, stockLevels } from './stock.ts';
import { orderConfirmation, newOrderNotifications, sendMail } from './mailer.ts';
import { rateLimit } from './rateLimit.ts';
import { quoteInquiry } from './quoteInquiry.ts';
import { withdrawal } from './withdrawal.ts';
import {
  KlarnaError,
  createSession,
  isConfigured,
  publicPaymentConfig,
  klarnaConfig,
  payloadForCustomOrder,
  payloadForOrder,
  notificationSecret,
  placeOrder as placeKlarnaOrder,
} from './klarna.ts';
import {
  ValidationError,
  parseCustomer,
  parseOrderLines,
  parseQuoteRequest,
} from './validation.ts';
import type { CustomOrder, Order, PaymentDetails } from './types.ts';

export const api = Router();
api.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/orders/')) res.set('Cache-Control', 'private, no-store');
  next();
});
api.use(quoteInquiry);
api.use(withdrawal);

const orderLimit = rateLimit({
  name: 'orders',
  windowMs: 60 * 60 * 1000,
  max: Number(process.env.RATE_LIMIT_ORDERS ?? 20),
  message: 'Många beställningar från samma nätverk. Försök igen om en stund.',
});

/**
 * En betalsession skapas om varje gång varukorgen ändras, så den gränsen måste
 * vara betydligt generösare än den för lagda ordrar.
 */
const sessionLimit = rateLimit({
  name: 'payment-sessions',
  windowMs: 60 * 60 * 1000,
  max: Number(process.env.RATE_LIMIT_SESSIONS ?? 120),
  message: 'För många betalförsök. Vänta en stund och försök igen.',
});

const quoteLimit = rateLimit({
  name: 'quote',
  windowMs: 60 * 1000,
  max: 120,
  message: 'För många prisförfrågningar. Vänta en stund och försök igen.',
});

api.get('/health', async (_req, res) => {
  res.json({ status: 'ok', products: (await publishedProducts()).length });
});

api.get('/appearance', async (_req, res) => {
  res.set('Cache-Control', 'no-store').json({ appearance: await readAppearance() });
});

api.get('/config', async (_req, res) => {
  res.json({
    materials: await allMaterials(),
    qualities: await allQualities(),
    categories: await allCategories(),
    quoteLimits: QUOTE_LIMITS,
    shipping: { fee: SHIPPING_FEE, freeThreshold: FREE_SHIPPING_THRESHOLD },
    upload: { maxBytes: MAX_UPLOAD_BYTES, extensions: ALLOWED_EXTENSIONS },
    payment: publicPaymentConfig(),
  });
});

api.get('/products', async (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : undefined;
  const search = typeof req.query.search === 'string' ? req.query.search.toLowerCase().trim() : '';

  let result = await publishedProducts();
  if (category && category !== 'alla') {
    const ids = categoryProductIds(await allCategories(), category);
    result = result.filter((product) => ids.has(product.category));
  }
  if (search) {
    result = result.filter((product) =>
      [product.name, product.tagline, product.description].join(' ').toLowerCase().includes(search),
    );
  }
  // Saldot är föränderligt och hämtas därför separat från katalogen.
  const levels = await stockLevels();
  res.json({
    products: result.map((product) => ({ ...product, stock: levels.get(product.id) ?? 0 })),
    total: result.length,
  });
});

api.get('/products/:slug', async (req, res) => {
  const product = await findProductBySlug(pathParam(req.params.slug));
  if (!product || product.published === false) {
    res.status(404).json({ error: 'Produkten hittades inte' });
    return;
  }
  // Samma kategori först, därefter de mest omtyckta så att raden alltid blir full.
  const catalog = await publishedProducts();
  const sameCategory = catalog.filter(
    (p) => p.id !== product.id && p.category === product.category,
  );
  const fillers = catalog
    .filter((p) => p.id !== product.id && p.category !== product.category)
    .sort((a, b) => b.rating * b.reviewCount - a.rating * a.reviewCount);
  const related = [...sameCategory, ...fillers].slice(0, 6);
  const levels = await stockLevels();
  const withStock = <T extends { id: string }>(entry: T) => ({
    ...entry,
    stock: levels.get(entry.id) ?? 0,
  });
  res.json({ product: withStock(product), related: related.map(withStock) });
});

api.post('/quote', quoteLimit, async (req, res) => {
  const request = await parseQuoteRequest(req.body);
  res.json({ request, quote: await quoteFor(request) });
});

/** Standardvärden när Klarna-nycklar saknas, så testläget kan räkna likadant. */
const paymentLocale = () =>
  klarnaConfig() ?? {
    purchaseCountry: 'SE',
    purchaseCurrency: 'SEK',
    locale: 'sv-SE',
  };

/**
 * Skapar en betalsession hos Klarna. Beloppet räknas alltid fram här av samma
 * kod som lägger ordern, så att widgeten visar exakt det kunden debiteras.
 */
api.post('/payments/session', sessionLimit, async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const config = paymentLocale();

  let payload;
  let summary: Pick<Order, 'lines' | 'subtotal' | 'shipping' | 'total'> | undefined;
  if (body.type === 'custom') {
    const request = await parseQuoteRequest(body.request);
    const projectName = String(body.projectName ?? '').trim() || 'Eget printjobb';
    payload = payloadForCustomOrder(
      { projectName, request, quote: await quoteFor(request) },
      config,
    );
  } else {
    const lines = await parseOrderLines(body.lines);
    const subtotal = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
    const shipping = shippingFor(subtotal);
    summary = { lines, subtotal, shipping, total: subtotal + shipping };
    payload = payloadForOrder(summary, config);
  }

  const session = await createSession(payload);
  res.json({
    session: {
      clientToken: session.clientToken,
      paymentMethodCategories: session.paymentMethodCategories,
      test: session.mock,
      ...(session.sandbox ? { sandbox: true } : {}),
    },
    amount: payload.order_amount,
    summary,
  });
});

/** Växlar in kundens auktorisering mot en riktig order hos Klarna. */
async function settle(
  authorizationToken: string | undefined,
  payload: ReturnType<typeof payloadForOrder>,
): Promise<PaymentDetails | undefined> {
  if (!isConfigured()) {
    // Utan nycklar sker ingen betalning. Ordern läggs ändå, men märks tydligt
    // som obetald i testläge i stället för att se betald ut.
    return { provider: 'klarna', status: 'avvaktar', test: true };
  }
  if (!authorizationToken) {
    // Betalningen kan också skötas via en länk i efterhand.
    return undefined;
  }
  const placed = await placeKlarnaOrder(authorizationToken, payload);
  return {
    provider: 'klarna',
    reference: placed.orderId,
    status: placed.sandbox ? 'avvaktar' : placed.fraudStatus === 'ACCEPTED' ? 'auktoriserad' : placed.fraudStatus === 'REJECTED' ? 'obetald' : 'avvaktar',
    fraudStatus: placed.fraudStatus,
    test: placed.mock || placed.sandbox === true,
    ...(placed.sandbox ? { sandbox: true } : {}),
  };
}

/** Bekräftelsemejlet får aldrig fälla en order som redan är betald och sparad. */
async function notify(order: Order | CustomOrder): Promise<void> {
  await Promise.all([orderConfirmation(order), ...newOrderNotifications(order)].map(async mail => {
    try { await sendMail(mail); }
    catch { console.error('Kunde inte skicka ordermejl', order.id, mail.to === order.customer.email ? 'kund' : 'intern avisering'); }
  }));
}

async function persistOrder(order: Order | CustomOrder): Promise<void> {
  try { await saveOrder(order); }
  catch (error) {
    // Without an external payment, a failed write must not consume stock or a file.
    // An accepted payment requires reconciliation before resources can be released.
    if (!order.payment?.reference) {
      if (order.type === 'shop') await release(order.lines);
      else if (order.fileId) await releaseUpload(order.fileId, order.id);
    }
    throw error;
  }
}

api.post('/orders', orderLimit, async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const customer = parseCustomer(body.customer);
  const lines = await parseOrderLines(body.lines);

  const subtotal = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const shipping = shippingFor(subtotal);

  const orderId = generateOrderNumber('S');
  if (body.expectedTotal !== undefined && body.expectedTotal !== subtotal + shipping) {
    res.status(409).json({ error: 'Priset har ändrats. Kontrollera den uppdaterade summan innan du beställer.' }); return;
  }
  // Saldot dras av innan betalningen, så att två kunder inte kan köpa samma
  // sista exemplar medan Klarna svarar.
  await reserve(lines);

  let payment;
  try {
    payment = await settle(
      typeof body.authorizationToken === 'string' ? body.authorizationToken : undefined,
      payloadForOrder(
        { lines, shipping, total: subtotal + shipping, id: orderId },
        paymentLocale(),
      ),
    );
  } catch (error) {
    await release(lines);
    throw error;
  }

  const order: Order = {
    id: orderId,
    type: 'shop',
    createdAt: new Date().toISOString(),
    status: 'mottagen',
    history: [{ status: 'mottagen', at: new Date().toISOString() }],
    customer,
    lines,
    subtotal,
    shipping,
    total: subtotal + shipping,
    payment,
  };

  await persistOrder(order);
  await notify(order);
  res.status(201).json({ order, accessToken: orderAccessToken(order) });
});

api.post('/custom-orders', orderLimit, async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const customer = parseCustomer(body.customer);
  const request = await parseQuoteRequest(body.request);

  const projectName = String(body.projectName ?? '').trim();
  const description = String(body.description ?? '').trim();
  const errors: Record<string, string> = {};
  if (projectName.length < 2) errors.projectName = 'Ge projektet ett namn.';
  if (description.length < 10)
    errors.description = 'Beskriv vad du vill ha printat (minst 10 tecken).';
  // Filnamnet tas från den uppladdade filens metadata, aldrig från klienten.
  const fileId = String(body.fileId ?? '').trim();
  const upload = fileId ? await readMeta(fileId) : undefined;
  if (fileId && !upload) {
    errors.fileId = 'Vi hittar inte din uppladdade fil. Ladda upp den igen.';
  } else if (upload?.claimedBy) {
    errors.fileId = 'Filen är redan kopplad till en annan beställning.';
  }
  if (Object.keys(errors).length > 0) throw new ValidationError(errors);

  const quote = await quoteFor(request);
  const orderId = generateOrderNumber('C');
  const articleNumber = await customArticle(upload?.sha256 ? customModelIdentity(customer.email, upload.sha256, request) : `order:${orderId}`);

  if (upload) {
    const claimed = await claimUpload(upload.id, orderId);
    if (!claimed) {
      throw new ValidationError({
        fileId: 'Filen kunde inte kopplas till ordern. Ladda upp den igen.',
      });
    }
  }

  let payment;
  try {
    payment = await settle(
      typeof body.authorizationToken === 'string' ? body.authorizationToken : undefined,
      payloadForCustomOrder({ projectName, request, quote, id: orderId }, paymentLocale()),
    );
  } catch (error) {
    if (upload) await releaseUpload(upload.id, orderId);
    throw error;
  }

  const order: CustomOrder = {
    articleNumber,
    id: orderId,
    type: 'custom',
    createdAt: new Date().toISOString(),
    status: 'mottagen',
    history: [{ status: 'mottagen', at: new Date().toISOString() }],
    customer,
    request,
    projectName,
    fileId: upload?.id,
    fileName: upload?.originalName,
    fileUrl: upload ? `/api/uploads/${upload.id}` : undefined,
    fileSize: upload?.size,
    description,
    quote,
    total: quote.total,
    payment,
  };

  await persistOrder(order);
  await notify(order);
  res.status(201).json({ order, accessToken: orderAccessToken(order) });
});

/**
 * Klarna hör av sig hit när en bedrägeriprövning som låg på PENDING landat.
 * Anropet är oautentiserat hos Klarna, så hemligheten i frågesträngen är det
 * som skiljer ett äkta anrop från ett påhittat.
 */
api.post('/payments/klarna/notification', async (req, res) => {
  const secret = notificationSecret();
  if (!secret || req.query.token !== secret) {
    res.status(401).json({ error: 'Ogiltig notifiering' });
    return;
  }

  const body = (req.body ?? {}) as { order_id?: unknown; event_type?: unknown };
  const klarnaOrderId = typeof body.order_id === 'string' ? body.order_id : '';
  const event = typeof body.event_type === 'string' ? body.event_type : '';
  if (!klarnaOrderId || !event) {
    res.status(400).json({ error: 'Saknar order_id eller event_type' });
    return;
  }
  if (!['FRAUD_RISK_ACCEPTED', 'FRAUD_RISK_REJECTED'].includes(event)) {
    res.status(400).json({ error: 'Okänd notifiering' });
    return;
  }

  const orders = await listOrders();
  const match = orders.find((order) => order.payment?.reference === klarnaOrderId);
  if (!match) {
    // Klarna gör om anropet senare om vi svarar med fel, så en okänd order
    // kvitteras med 200 för att inte fastna i en loop.
    console.warn('Klarna-notifiering för okänd order', klarnaOrderId);
    res.status(200).json({ ok: true });
    return;
  }

  const status = event === 'FRAUD_RISK_ACCEPTED' ? 'auktoriserad' : 'obetald';
  await updateOrder(match.id, (order) => ({
    ...order,
    payment: order.payment ? {
      ...order.payment,
      // En testnotifiering får aldrig göra en sandbox- eller mockorder skarpt auktoriserad.
      status: order.payment.test || order.payment.sandbox ? 'avvaktar' : status,
      fraudStatus: event,
    } : order.payment,
  }));

  res.json({ ok: true });
});

api.get('/orders/:id', rateLimit({ name: 'order-access', windowMs: 60000, max: 30, message: 'För många försök. Vänta en stund.' }), async (req, res) => {
  if (!/^Bearer [a-f0-9]{64}$/.test(req.get('authorization') ?? '')) {
    res.status(404).json({ error: 'Använd din privata orderlänk eller kontakta support@formlabb.se.' });
    return;
  }
  const order = await findOrder(pathParam(req.params.id));
  if (!order || !validOrderAccess(order, req.get('authorization'))) {
    res.status(404).json({ error: 'Ordern hittades inte' });
    return;
  }
  res.json({ order: publicOrder(order) });
});
