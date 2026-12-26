import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { App } from '../src/App';
import { SignDesignerPage } from '../src/pages/SignDesignerPage';
import { CartProvider } from '../src/lib/cart';
import { AppearanceProvider } from '../src/lib/appearance';
import { ApiError, sendQuoteInquiry } from '../src/lib/api';

vi.mock('../src/lib/api', async importOriginal => ({
  ...await importOriginal<typeof import('../src/lib/api')>(),
  fetchConfig: vi.fn().mockResolvedValue({ categories: [], materials: [] }),
  fetchAppearance: vi.fn().mockResolvedValue({ appearance: { theme: 'nordic' } }),
  sendQuoteInquiry: vi.fn().mockResolvedValue({ ok: true }),
}));

function renderDesigner() {
  render(<MemoryRouter initialEntries={['/designa-skylt']}><SignDesignerPage /></MemoryRouter>);
}

const makeBlobUrl = vi.fn(() => 'blob:sign-logo-test');
const revokeBlobUrl = vi.fn();

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.mocked(sendQuoteInquiry).mockReset();
  vi.mocked(sendQuoteInquiry).mockResolvedValue({ ok: true });
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: makeBlobUrl });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeBlobUrl });
  makeBlobUrl.mockClear();
  revokeBlobUrl.mockClear();
});
afterEach(() => { vi.clearAllMocks(); });

it('öppnar designverktyget via butikens riktiga route', async () => {
  render(<MemoryRouter initialEntries={['/designa-skylt']}><CartProvider><AppearanceProvider><App /></AppearanceProvider></CartProvider></MemoryRouter>);
  expect(await screen.findByRole('heading', { name: 'Designa din egen skylt' })).toBeVisible();
  expect(screen.getByRole('img', { name: 'Förhandsvisning av din skylt' })).toBeVisible();
});

it('uppdaterar form, text, färger, ram, mått och montering i liveförhandsvisningen', async () => {
  const user = userEvent.setup();
  renderDesigner();
  const preview = screen.getByTestId('sign-preview');
  expect(within(preview).getByText('DIN SKYLT')).toBeInTheDocument();
  const original = preview.querySelector('path')?.getAttribute('d');
  await user.click(screen.getByRole('button', { name: 'Oval' }));
  expect(preview.querySelector('path')?.getAttribute('d')).not.toBe(original);
  await user.type(screen.getByLabelText('Text rad 1'), 'Robert & Co');
  await user.type(screen.getByLabelText('Text rad 2 (valfritt)'), 'Välkomna');
  expect(within(preview).getByText('Robert & Co')).toBeInTheDocument();
  expect(within(preview).getByText('Välkomna')).toBeInTheDocument();
  expect(within(preview).queryByText('DIN SKYLT')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: /Aa Klassisk/ }));
  expect(preview.querySelector('g')).toHaveAttribute('font-family', 'Georgia, serif');
  await user.click(screen.getByRole('button', { name: 'Färgtema Hav' }));
  expect(preview.querySelector('path')).toHaveAttribute('fill', '#123d6a');
  expect(preview.querySelector('g')).toHaveAttribute('fill', '#ffffff');
  fireEvent.change(screen.getByLabelText('Ramfärg'), { target: { value: '#ad7631' } });
  expect(preview.querySelector('path')).toHaveAttribute('stroke', '#ad7631');
  await user.click(screen.getByLabelText('Visa färgad ram'));
  expect(preview.querySelector('path')).toHaveAttribute('stroke-width', '0');
  await user.click(screen.getByRole('button', { name: '300 × 120 × 4 mm' }));
  await user.click(screen.getByRole('button', { name: 'Clips / militärbricka' }));
  expect(within(screen.getByRole('complementary', { name: 'Förhandsvisning' })).getByText('300 × 120 × 4 mm')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Clips / militärbricka' })).toHaveAttribute('aria-pressed', 'true');
});

it('skickar rätt sex textfält samt båda originalfilerna till befintligt offert-API', async () => {
  const user = userEvent.setup();
  renderDesigner();
  await user.click(screen.getByRole('button', { name: 'Valv' }));
  await user.type(screen.getByLabelText('Text rad 1'), 'Anna Blom');
  await user.type(screen.getByLabelText('Text rad 2 (valfritt)'), 'Verkstad');
  await user.click(screen.getByRole('button', { name: /Aa Kraftig/ }));
  await user.click(screen.getByRole('button', { name: 'Färgtema Natur' }));
  await user.click(screen.getByRole('button', { name: 'Väggmontering' }));
  for (const [label, value] of [['Bredd (mm) *', '202.5'], ['Höjd (mm) *', '90'], ['Tjocklek (mm) *', '5']] as const) {
    await user.clear(screen.getByLabelText(label));
    await user.type(screen.getByLabelText(label), value);
  }
  const logo = new File(['mock png bytes'], 'logo.png', { type: 'image/png' });
  const model = new File(['solid model'], 'sign.stl', { type: 'application/octet-stream' });
  await user.upload(screen.getByLabelText('Logotyp eller referensbild'), logo);
  expect(await screen.findByTestId('sign-logo')).toHaveAttribute('href', 'blob:sign-logo-test');
  await user.upload(screen.getByLabelText('Egen 3D-fil'), model);
  await user.type(screen.getByLabelText('Namn *'), 'Anna Andersson');
  await user.type(screen.getByLabelText('E-post *'), 'anna@example.test');
  await user.type(screen.getByLabelText('Övriga önskemål (valfritt)'), 'Två skyltar i PETG.');
  await user.click(screen.getByRole('button', { name: 'Skicka förfrågan om skylten' }));
  expect(await screen.findByRole('heading', { name: 'Tack! Din skyltförfrågan är skickad.' })).toBeVisible();
  expect(sendQuoteInquiry).toHaveBeenCalledTimes(1);
  const data = vi.mocked(sendQuoteInquiry).mock.lastCall![0];
  expect([...data.keys()].sort()).toEqual(['depth', 'description', 'email', 'height', 'model', 'name', 'photoFront', 'width']);
  expect(data.get('name')).toBe('Anna Andersson');
  expect(data.get('email')).toBe('anna@example.test');
  expect(data.get('width')).toBe('202.5');
  expect(data.get('height')).toBe('90');
  expect(data.get('depth')).toBe('5');
  expect(data.get('photoFront')).toBe(logo);
  expect(data.get('model')).toBe(model);
  const description = String(data.get('description'));
  for (const text of ['Form: Valv', '202.5 × 90 × 5 mm', 'Text rad 1: Anna Blom', 'Text rad 2: Verkstad', 'Typsnitt: Kraftig',
    'Bakgrundsfärg: #f2eade; textfärg: #314b3e; ram: #8b9b80', 'Montering: Väggmontering', 'Logotyp/referensbild: Bifogad',
    'Egen 3D-fil: Bifogad', 'Övrigt: Två skyltar i PETG.']) expect(description).toContain(text);
});

it('kräver namn och e-post samt giltiga mått, men inte bild eller 3D-fil', async () => {
  const user = userEvent.setup();
  renderDesigner();
  for (const label of ['Namn *','E-post *','Bredd (mm) *','Höjd (mm) *','Tjocklek (mm) *']) expect(screen.getByLabelText(label)).toBeRequired();
  await user.type(screen.getByLabelText('Text rad 1'), 'Namnskylt');
  await user.click(screen.getByRole('button', { name: 'Skicka förfrågan om skylten' }));
  expect(sendQuoteInquiry).not.toHaveBeenCalled();
  await user.type(screen.getByLabelText('Namn *'), 'Anna Andersson');
  await user.type(screen.getByLabelText('E-post *'), 'anna@example.test');
  await user.clear(screen.getByLabelText('Tjocklek (mm) *'));
  await user.type(screen.getByLabelText('Tjocklek (mm) *'), '0');
  await user.click(screen.getByRole('button', { name: 'Skicka förfrågan om skylten' }));
  expect(sendQuoteInquiry).not.toHaveBeenCalled();
  await user.clear(screen.getByLabelText('Tjocklek (mm) *'));
  await user.type(screen.getByLabelText('Tjocklek (mm) *'), '2');
  await user.click(screen.getByRole('button', { name: 'Skicka förfrågan om skylten' }));
  expect(await screen.findByRole('heading', { name: 'Tack! Din skyltförfrågan är skickad.' })).toBeVisible();
  expect(vi.mocked(sendQuoteInquiry).mock.lastCall![0].has('model')).toBe(false);
  expect(vi.mocked(sendQuoteInquiry).mock.lastCall![0].has('photoFront')).toBe(false);
});

it('avvisar fel bildformat och för stor modellfil och kan sedan ta bort båda', async () => {
  const user = userEvent.setup({ applyAccept: false });
  renderDesigner();
  await user.upload(screen.getByLabelText('Logotyp eller referensbild'), new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' }));
  expect(screen.getByText('Välj en PNG- eller JPG-bild.')).toBeVisible();
  expect(screen.queryByTestId('sign-logo')).not.toBeInTheDocument();
  expect(makeBlobUrl).not.toHaveBeenCalled();
  await user.upload(screen.getByLabelText('Egen 3D-fil'), new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'big.3mf'));
  expect(screen.getByText('Filen får inte vara tom eller större än 8 MB.')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Ta bort bild' }));
  await user.click(screen.getByRole('button', { name: 'Ta bort 3D-fil' }));
  expect(screen.queryByText('Välj en PNG- eller JPG-bild.')).not.toBeInTheDocument();
  expect(screen.queryByText('Filen får inte vara tom eller större än 8 MB.')).not.toBeInTheDocument();
});

it('behåller användarens design och återger serverfel för nytt försök', async () => {
  vi.mocked(sendQuoteInquiry).mockRejectedValueOnce(new ApiError('Försök igen senare.', 502));
  const user = userEvent.setup();
  renderDesigner();
  await user.type(screen.getByLabelText('Text rad 1'), 'Egen tavla');
  await user.type(screen.getByLabelText('Namn *'), 'Anna Andersson');
  await user.type(screen.getByLabelText('E-post *'), 'anna@example.test');
  await user.click(screen.getByRole('button', { name: 'Skicka förfrågan om skylten' }));
  expect(await screen.findByText('Försök igen senare.')).toBeVisible();
  expect(screen.getByLabelText('Text rad 1')).toHaveValue('Egen tavla');
  expect(screen.getByRole('button', { name: 'Skicka förfrågan om skylten' })).toBeEnabled();
});

it('frigör den lokala logotypens objekt-URL när bilden tas bort', async () => {
  const user = userEvent.setup();
  const { unmount } = render(<MemoryRouter><SignDesignerPage /></MemoryRouter>);
  await user.upload(screen.getByLabelText('Logotyp eller referensbild'), new File(['logo'], 'logo.jpg', { type: 'image/jpeg' }));
  expect(await screen.findByTestId('sign-logo')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Ta bort bild' }));
  await waitFor(() => expect(revokeBlobUrl).toHaveBeenCalledWith('blob:sign-logo-test'));
  expect(screen.queryByTestId('sign-logo')).not.toBeInTheDocument();
  unmount();
});
