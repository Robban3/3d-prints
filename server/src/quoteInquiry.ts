import { Router } from 'express';
import multer from 'multer';
import sharp from 'sharp';
import { mailIsConfigured, OWNER_NOTIFICATION_EMAIL, sendMail } from './mailer.ts';
import { escapeMail, mailLayout } from './mailLayout.ts';
import { rateLimit } from './rateLimit.ts';
import { ALLOWED_EXTENSIONS, extensionOf, isAllowedFileName } from './uploads.ts';
import { ValidationError } from './validation.ts';

const dimensionFields = [
  { field: 'height', label: 'Höjd' },
  { field: 'width', label: 'Bredd' },
  { field: 'depth', label: 'Djup' },
] as const;
const photoViews = [
  { field: 'photoFront', label: 'Framifrån', name: 'framifran' },
  { field: 'photoBack', label: 'Bakifrån', name: 'bakifran' },
  { field: 'photoLeft', label: 'Vänster', name: 'vanster' },
  { field: 'photoRight', label: 'Höger', name: 'hoger' },
] as const;
const maxPhoto = 4 * 1024 * 1024;
const maxPixels = 40_000_000;
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const jpegSignature = Buffer.from([255, 216, 255]);

async function photoFormat(photo: Express.Multer.File): Promise<'png' | 'jpeg' | null> {
  const ext = extensionOf(photo.originalname);
  const format = ext === '.png' && photo.buffer.subarray(0, 8).equals(pngSignature) ? 'png'
    : (ext === '.jpg' || ext === '.jpeg') && photo.buffer.subarray(0, 3).equals(jpegSignature) ? 'jpeg' : null;
  if (!format) return null;
  try {
    const meta = await sharp(photo.buffer, { limitInputPixels: maxPixels }).metadata();
    return meta.format === format && meta.width && meta.height && meta.width * meta.height <= maxPixels ? format : null;
  } catch { return null; }
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, fieldSize: 12 * 1024, fields: 6, files: 5, parts: 12 },
}).fields([{ name: 'model', maxCount: 1 }, ...photoViews.map(({ field }) => ({ name: field, maxCount: 1 }))]);
const limit = rateLimit({
  name: 'quote-inquiry',
  windowMs: 60 * 60 * 1000,
  max: 8,
  message: 'För många offertförfrågningar. Försök igen om en stund.',
});

export const quoteInquiry = Router();
quoteInquiry.post('/quote-inquiries', limit, (req, res, next) => {
  if (req.get('sec-fetch-site') === 'cross-site') {
    res.status(403).json({ error: 'Skicka förfrågan från Formlabbs webbplats.' });
    return;
  }
  if (!req.is('multipart/form-data')) {
    res.status(415).json({ error: 'Skicka förfrågan via formuläret.' });
    return;
  }
  upload(req, res, (error: unknown) => {
    if (!error) { next(); return; }
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      const field = error.field ?? 'model';
      next(new ValidationError({ [field]: field === 'model' ? '3D-filen får vara högst 8 MB.' : 'Bilden får vara högst 4 MB.' }));
      return;
    }
    res.status(400).json({ error: 'Formuläret eller filen kunde inte läsas. Försök igen.' });
  });
}, async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
  const files = req.files as Record<string, Express.Multer.File[]> | undefined;
  const file = files?.model?.[0];
  const fields: Record<string, string> = {};
  if (!name || name.length > 120 || /[\x00-\x1f\x7f]/.test(name))
    fields.name = 'Ange ditt namn (högst 120 tecken).';
  if (email.length > 254 || !/^[^\s@<>,;:"()\\]+@[^\s@<>,;:"()\\]+\.[^\s@<>,;:"()\\]{2,}$/.test(email))
    fields.email = 'Ange en giltig e-postadress.';
  if (description.length < 10 || description.length > 2000)
    fields.description = 'Beskriv vad du behöver med 10–2 000 tecken.';
  const dimensions: string[] = [];
  for (const { field, label } of dimensionFields) {
    const raw = typeof req.body?.[field] === 'string' ? req.body[field].trim() : '';
    const value = Number(raw.replace(',', '.'));
    if (!/^\d+(?:[.,]\d+)?$/.test(raw) || !Number.isFinite(value) || value < 0.1 || value > 100000) {
      fields[field] = 'Ange ett mått mellan 0,1 och 100 000 mm.';
    } else {
      dimensions.push(`${label}: ${String(value).replace('.', ',')} mm`);
    }
  }
  if (file && (!file.size || !isAllowedFileName(file.originalname)))
    fields.model = `Bifoga en 3D-fil i något av dessa format: ${ALLOWED_EXTENSIONS.join(', ')}.`;
  const photos: { label: string; filename: string; content: Buffer; contentType: string }[] = [];
  for (const { field, label, name } of photoViews) {
    const photo = files?.[field]?.[0];
    if (!photo) continue;
    if (!photo.size || photo.size > maxPhoto) {
      fields[field] = 'Bilden får inte vara tom eller större än 4 MB.';
      continue;
    }
    const format = await photoFormat(photo);
    if (!format) {
      fields[field] = 'Välj en giltig PNG- eller JPG-bild på högst 40 megapixlar.';
      continue;
    }
    photos.push({ label, filename: `${name}.${format === 'jpeg' ? 'jpg' : 'png'}`, content: photo.buffer, contentType: `image/${format}` });
  }
  if (Object.keys(fields).length) throw new ValidationError(fields);

  if (process.env.NODE_ENV === 'production' && !mailIsConfigured()) {
    res.status(503).json({ error: 'Offertformuläret är tillfälligt stängt. Mejla support@formlabb.se.' });
    return;
  }
  const to = process.env.ADMIN_EMAIL?.trim() || 'support@formlabb.se';
  const title = 'Ny offertförfrågan om 3D-print';
  const notice = 'En kund vill ha prisförslag. Det här är ingen beställning.';
  const dimensionText = dimensions.join(', ');
  const model = file ? file.originalname : 'Ingen fil bifogad';
  const views = photos.length ? photos.map(({ label, filename }) => `${label}: ${filename}`) : ['Inga bilder bifogade'];
  const attachments = [
    ...(file ? [{ filename: file.originalname, content: file.buffer }] : []),
    ...photos.map(({ filename, content, contentType }) => ({ filename, content, contentType })),
  ];
  const body = [
    `<p style="margin:0 0 20px">${notice}</p>`,
    `<p style="margin:0 0 16px"><strong>Kundens namn</strong><br>${escapeMail(name)}</p>`,
    `<p style="margin:0 0 16px"><strong>Kundens e-post</strong><br>${escapeMail(email)}</p>`,
    `<p style="margin:0 0 16px"><strong>Beskrivning</strong><br>${escapeMail(description).replace(/\r\n?|\n/g, '<br>')}</p>`,
    `<p style="margin:0 0 16px"><strong>Önskade mått</strong><br>${escapeMail(dimensionText)}</p>`,
    `<p style="margin:0 0 16px"><strong>3D-fil</strong><br>${escapeMail(model)}</p>`,
    `<p style="margin:0"><strong>Referensbilder</strong><br>${views.map(escapeMail).join('<br>')}</p>`,
  ].join('');
  try {
    await sendMail({
      to,
      ...(to.toLowerCase() !== OWNER_NOTIFICATION_EMAIL ? { cc: OWNER_NOTIFICATION_EMAIL } : {}),
      replyTo: email,
      subject: title,
      text: `${notice}\n\nKundens namn: ${name}\nKundens e-post: ${email}\n\nBeskrivning:\n${description}\n\nÖnskade mått: ${dimensionText}\n\n3D-fil: ${model}\n\nReferensbilder:\n${views.join('\n')}\n\nSvara på det här mejlet för att kontakta kunden.`,
      html: mailLayout('OFFERTFÖRFRÅGAN', title, body, undefined, { internal: true }),
      ...(attachments.length ? { attachments } : {}),
    }, { htmlPreview: true });
  } catch {
    res.status(502).json({ error: 'Förfrågan gick inte att skicka. Försök igen eller mejla support@formlabb.se.' });
    return;
  }
  res.status(201).json({ ok: true });
});
