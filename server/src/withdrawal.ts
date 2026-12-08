import { mkdir, rename } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Router } from 'express';
import { readFile, readdir, writeFile } from './stateFiles.ts';
import { mailIsConfigured, OWNER_NOTIFICATION_EMAIL, sendMail } from './mailer.ts';
import { rateLimit } from './rateLimit.ts';

const directory = () => resolve(process.env.WITHDRAWAL_STORE ?? 'data/withdrawals');
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const emailAddress = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;
const retryInterval = 5 * 60_000;
const maxAttempts = 6;
const dateFormat = new Intl.DateTimeFormat('sv-SE', {
  dateStyle: 'long', timeStyle: 'medium', timeZone: 'Europe/Stockholm',
});

interface Notice {
  id: string;
  name: string;
  orderReference: string;
  email: string;
  scope: string;
  receivedAt: string;
  attempts: number;
  lastAttempt?: number;
  customerSent?: boolean;
  workshopSent?: boolean;
}

const active = new Map<string, Promise<unknown>>();
async function serialize<T>(id: string, operation: () => Promise<T>): Promise<T> {
  const operationRun = (active.get(id) ?? Promise.resolve()).catch(() => undefined).then(operation);
  active.set(id, operationRun);
  try { return await operationRun; }
  finally { if (active.get(id) === operationRun) active.delete(id); }
}

async function load(id: string): Promise<Notice | undefined> {
  try { return JSON.parse(await readFile(join(directory(), id + '.json'), 'utf8')) as Notice; }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
}
async function save(notice: Notice): Promise<void> {
  await mkdir(directory(), { recursive: true, mode: 0o700 });
  const path = join(directory(), notice.id + '.json');
  const data = JSON.stringify(notice);
  if (process.env.STATE_BUCKET) await writeFile(path, data, { mode: 0o600 });
  else {
    await writeFile(path + '.tmp', data, { mode: 0o600 });
    await rename(path + '.tmp', path);
  }
}

function receipt(notice: Notice): string {
  return [
    'Formlabb.se – Mottagningsbevis för ångermeddelande',
    '',
    'Vi har tagit emot ditt meddelande om att du vill ångra köpet.',
    `Mottaget: ${dateFormat.format(new Date(notice.receivedAt))} (svensk tid)`,
    `Referens: ${notice.id}`,
    `Ordernummer eller orderreferens: ${notice.orderReference}`,
    `Gäller: ${notice.scope}`,
    '',
    'Detta är ett bevis på att meddelandet tagits emot, inte ett besked om återbetalning. Formlabb återkommer om nästa steg.',
    'Frågor? Mejla support@formlabb.se och ange referensen ovan.',
  ].join('\n');
}

async function notify(notice: Notice): Promise<void> {
  if ((notice.customerSent && notice.workshopSent) || notice.attempts >= maxAttempts ||
      (notice.lastAttempt && Date.now() - notice.lastAttempt < retryInterval)) return;
  notice.attempts++;
  notice.lastAttempt = Date.now();
  await save(notice);

  const subject = 'Ångra köp – mottagningsbevis från Formlabb';
  if (!notice.customerSent) {
    try { notice.customerSent = (await sendMail({ to: notice.email, subject, text: receipt(notice) })).delivered; }
    catch { console.error('Kunde inte skicka mottagningsbevis', notice.id); }
    await save(notice);
  }
  if (!notice.workshopSent) {
    const to = process.env.ADMIN_EMAIL?.trim() || 'support@formlabb.se';
    try {
      notice.workshopSent = (await sendMail({
        to,
        ...(to.toLowerCase() !== OWNER_NOTIFICATION_EMAIL ? { cc: OWNER_NOTIFICATION_EMAIL } : {}),
        subject: 'Nytt ångermeddelande – Formlabb',
        text: `${receipt(notice)}\n\nKundens namn: ${notice.name}\nKundens e-post: ${notice.email}\n\nKontrollera beställningen i Verkstaden. Ingen automatisk återbetalning har gjorts.`,
      })).delivered;
    } catch { console.error('Kunde inte avisera verkstaden om ångermeddelande', notice.id); }
    await save(notice);
  }
}

export async function retryWithdrawalMail(): Promise<void> {
  if (!mailIsConfigured()) return;
  let files: string[];
  try { files = await readdir(directory()); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
  // Recover pending mail after a restart without reading the full history of orders.
  const dueAfter = Date.now() - 3 * 86400_000;
  let processed = 0;
  for (const file of files) {
    const id = file.slice(0, -5);
    if (!file.endsWith('.json') || !uuid.test(id) || active.has(id)) continue;
    await serialize(id, async () => {
      const row = await load(id);
      if (row && !(row.customerSent && row.workshopSent) && row.attempts < maxAttempts &&
          Date.parse(row.receivedAt) >= dueAfter && (!row.lastAttempt || Date.now() - row.lastAttempt >= retryInterval)) {
        await notify(row);
        processed++;
      }
    });
    if (processed >= 10) break;
  }
}

export const withdrawal = Router();
withdrawal.post('/withdrawals',
  rateLimit({ name: 'withdrawal', windowMs: 15 * 60_000, max: 10, message: 'För många försök. Vänta en stund eller mejla support@formlabb.se.' }),
  async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const body = req.body as Record<string, unknown> | undefined;
    const field = (key: string) => typeof body?.[key] === 'string' ? (body[key] as string).trim() : '';
    const candidate = {
      id: field('id'), name: field('name'), orderReference: field('orderReference'),
      email: field('email'), scope: field('scope'),
    };
    const singleLine = (text: string, length: number) => text.length > 0 && text.length <= length && !/[\x00-\x1f\x7f]/.test(text);
    if (!uuid.test(candidate.id) || !singleLine(candidate.name, 120) ||
      !singleLine(candidate.orderReference, 120) || candidate.email.length > 254 || !emailAddress.test(candidate.email) ||
      !singleLine(candidate.scope, 300) || body?.confirm !== true) {
      res.status(400).json({ error: 'Kontrollera namn, orderreferens, e-post och vilken vara meddelandet gäller.' });
      return;
    }
    const arrived = new Date().toISOString();
    await serialize(candidate.id, async () => {
      let row = await load(candidate.id);
      if (row && (row.name !== candidate.name || row.orderReference !== candidate.orderReference ||
        row.email !== candidate.email || row.scope !== candidate.scope)) {
        res.status(409).json({ error: 'Uppgifterna har ändrats. Granska dem och skicka igen.' });
        return;
      }
      const isNew = !row;
      if (!row) {
        row = { ...candidate, receivedAt: arrived, attempts: 0 };
        await save(row);
      }
      try { await notify(row); }
      catch { console.error('Kunde inte uppdatera mailstatus för ångermeddelande', row.id); }
      res.status(isNew ? 201 : 200).json({ id: row.id, receivedAt: row.receivedAt, emailed: !!row.customerSent, receipt: receipt(row) });
    });
  });
