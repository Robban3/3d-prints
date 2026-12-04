import { Router } from 'express';
import multer from 'multer';
import { mailIsConfigured, OWNER_NOTIFICATION_EMAIL, sendMail } from './mailer.ts';
import { escapeMail, mailLayout } from './mailLayout.ts';
import { rateLimit } from './rateLimit.ts';
import { ALLOWED_EXTENSIONS, isAllowedFileName } from './uploads.ts';
import { ValidationError } from './validation.ts';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, fieldSize: 12 * 1024, fields: 2, files: 1 },
}).single('model');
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
      next(new ValidationError({ model: 'Filen får vara högst 8 MB.' }));
      return;
    }
    res.status(400).json({ error: 'Formuläret eller filen kunde inte läsas. Försök igen.' });
  });
}, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
  const file = req.file;
  const fields: Record<string, string> = {};
  if (email.length > 254 || !/^[^\s@<>,;:"()\\]+@[^\s@<>,;:"()\\]+\.[^\s@<>,;:"()\\]{2,}$/.test(email))
    fields.email = 'Ange en giltig e-postadress.';
  if (description.length < 10 || description.length > 2000)
    fields.description = 'Beskriv vad du behöver med 10–2 000 tecken.';
  if (file && (!file.size || !isAllowedFileName(file.originalname)))
    fields.model = `Bifoga en 3D-fil i något av dessa format: ${ALLOWED_EXTENSIONS.join(', ')}.`;
  if (Object.keys(fields).length) throw new ValidationError(fields);

  if (process.env.NODE_ENV === 'production' && !mailIsConfigured()) {
    res.status(503).json({ error: 'Offertformuläret är tillfälligt stängt. Mejla support@formlabb.se.' });
    return;
  }
  const to = process.env.ADMIN_EMAIL?.trim() || 'support@formlabb.se';
  const title = 'Ny offertförfrågan om 3D-print';
  const notice = 'En kund vill ha prisförslag. Det här är ingen beställning.';
  const model = file ? file.originalname : 'Ingen fil bifogad';
  const body = [
    `<p style="margin:0 0 20px">${notice}</p>`,
    `<p style="margin:0 0 16px"><strong>Kundens e-post</strong><br>${escapeMail(email)}</p>`,
    `<p style="margin:0 0 16px"><strong>Beskrivning</strong><br>${escapeMail(description).replace(/\r\n?|\n/g, '<br>')}</p>`,
    `<p style="margin:0"><strong>3D-fil</strong><br>${escapeMail(model)}</p>`,
  ].join('');
  try {
    await sendMail({
      to,
      ...(to.toLowerCase() !== OWNER_NOTIFICATION_EMAIL ? { cc: OWNER_NOTIFICATION_EMAIL } : {}),
      replyTo: email,
      subject: title,
      text: `${notice}\n\nKundens e-post: ${email}\n\nBeskrivning:\n${description}\n\n3D-fil: ${model}\n\nSvara på det här mejlet för att kontakta kunden.`,
      html: mailLayout('OFFERTFÖRFRÅGAN', title, body, undefined, { internal: true }),
      ...(file ? { attachments: [{ filename: file.originalname, content: file.buffer }] } : {}),
    }, { htmlPreview: true });
  } catch {
    res.status(502).json({ error: 'Förfrågan gick inte att skicka. Försök igen eller mejla support@formlabb.se.' });
    return;
  }
  res.status(201).json({ ok: true });
});
