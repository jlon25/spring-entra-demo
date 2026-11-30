import { expect, test, type Page, type Response } from '@playwright/test';

const username = process.env['DEV_IDENTITY_USERNAME'] ?? 'local-user';
const password = process.env['DEV_IDENTITY_PASSWORD'];
if (!password) throw new Error('Configure disposable development credentials for browser tests.');

// Every journey uses the real local identity provider, API and PostgreSQL.
// Only fictitious venue labels are submitted; no API responses are mocked.
async function login(page: Page): Promise<void> {
  await page.goto('/login');
  await page.locator('#language').selectOption('fr');
  await page.getByLabel('Nom d’utilisateur', { exact: true }).fill(username);
  await page.getByLabel('Mot de passe', { exact: true }).fill(password!);
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Accueil', exact: true })).toBeVisible();
}

async function openVenues(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Lieux', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Lieux d’audition', exact: true })).toBeVisible();
}

function writeResponse(page: Page, method: 'POST' | 'PUT'): Promise<Response> {
  return page.waitForResponse(response => response.request().method() === method
    && /^\/api\/hearing-venues(?:\/[^/]+)?$/.test(new URL(response.url()).pathname));
}

async function createVenue(page: Page, label: string): Promise<Response> {
  await page.getByRole('button', { name: 'Nouveau lieu', exact: true }).click();
  await page.getByLabel('Libellé', { exact: true }).fill(label);
  const response = writeResponse(page, 'POST');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  const created = await response;
  expect(created.status()).toBe(201);
  await expect(page.getByRole('button', { name: 'Modifier ' + label, exact: true })).toBeVisible();
  return created;
}

test('creates and edits a label with a stable ID and persists it after reload', async ({ page }) => {
  const label = 'Fictitious-venue-crud-' + Date.now();
  await login(page);
  await openVenues(page);
  const created = await createVenue(page, label);
  expect(Object.keys(created.request().postDataJSON()).sort()).toEqual(['label']);
  const initial = await created.json();
  expect(Object.keys(initial).sort()).toEqual(['id', 'label', 'version']);
  expect(initial.version).toBe(0);
  await page.getByRole('button', { name: 'Modifier ' + label, exact: true }).click();
  await expect(page.getByLabel('Libellé', { exact: true })).toHaveValue(label);
  await page.getByLabel('Libellé', { exact: true }).fill(label + '-updated');
  const updated = writeResponse(page, 'PUT');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  const saved = await updated;
  expect(saved.status()).toBe(200);
  expect(Object.keys(saved.request().postDataJSON()).sort()).toEqual(['label', 'version']);
  const current = await saved.json();
  expect(current.id).toBe(initial.id);
  expect(current.version).toBe(1);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Lieux d’audition', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Modifier ' + label + '-updated', exact: true }).click();
  await expect(page.getByLabel('Libellé', { exact: true })).toHaveValue(label + '-updated');
});

test('rejects blank and overlong labels locally before any API write', async ({ page }) => {
  let writes = 0;
  page.on('request', request => {
    if (['POST', 'PUT'].includes(request.method())
        && /^\/api\/hearing-venues(?:\/[^/]+)?$/.test(new URL(request.url()).pathname)) writes++;
  });
  await login(page);
  await openVenues(page);
  await page.getByRole('button', { name: 'Nouveau lieu', exact: true }).click();
  const input = page.getByLabel('Libellé', { exact: true });
  for (const value of ['   ', 'x'.repeat(121)]) {
    await input.fill(value);
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByRole('dialog')).toBeVisible();
  }
  expect(writes).toBe(0);
});

test('preserves a stale draft and requires explicit reload before a successful retry', async ({ page }) => {
  const label = 'Fictitious-venue-concurrent-' + Date.now();
  await login(page);
  await openVenues(page);
  await createVenue(page, label);
  await page.getByRole('button', { name: 'Modifier ' + label, exact: true }).click();
  const second = await page.context().newPage();
  try {
    await login(second);
    await openVenues(second);
    await second.getByRole('button', { name: 'Modifier ' + label, exact: true }).click();
    await expect(second.getByLabel('Libellé', { exact: true })).toHaveValue(label);
    await page.getByLabel('Libellé', { exact: true }).fill(label + '-first');
    const first = writeResponse(page, 'PUT');
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    expect((await first).status()).toBe(200);
    await second.getByLabel('Libellé', { exact: true }).fill(label + '-draft');
    const stale = writeResponse(second, 'PUT');
    await second.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    expect((await stale).status()).toBe(409);
    await expect(second.getByRole('dialog')).toBeVisible();
    await expect(second.getByLabel('Libellé', { exact: true })).toHaveValue(label + '-draft');
    await second.getByRole('button', { name: 'Recharger la version serveur', exact: true }).click();
    await expect(second.getByLabel('Libellé', { exact: true })).toHaveValue(label + '-first');
    await second.getByLabel('Libellé', { exact: true }).fill(label + '-retry');
    const retried = writeResponse(second, 'PUT');
    await second.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    expect((await retried).status()).toBe(200);
    await second.reload();
    await expect(second.getByRole('button', { name: 'Modifier ' + label + '-retry', exact: true })).toBeVisible();
  } finally {
    await second.close();
  }
});

const copy = {
  de: { heading: 'Anhörungsorte', create: 'Neuer Ort', label: 'Bezeichnung' },
  it: { heading: 'Luoghi di audizione', create: 'Nuovo luogo', label: 'Denominazione' }
} as const;

for (const language of ['de', 'it'] as const) {
  test('keeps real venue actions and modal keyboard access usable at 320px in ' + language, async ({ page }) => {
    const label = 'Fictitious-venue-' + language + '-' + Date.now() + '-' + 'LongWord'.repeat(6);
    await login(page);
    await openVenues(page);
    await createVenue(page, label);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.locator('#language').selectOption(language);
    await expect(page.locator('html')).toHaveAttribute('lang', language);
    await expect(page.getByRole('heading', { name: copy[language].heading, exact: true })).toBeVisible();
    const editName = language === 'de' ? label + ' bearbeiten' : 'Modifica ' + label;
    const edit = page.getByRole('button', { name: editName, exact: true });
    for (const control of [edit, page.getByRole('button', { name: copy[language].create, exact: true })]) {
      await control.scrollIntoViewIfNeeded();
      const box = await control.boundingBox();
      if (!box) throw new Error('Venue touch action is not rendered');
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() =>
      document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1
    )).toBe(true);
    await expect(edit.locator('svg')).toHaveAttribute('aria-hidden', 'true');
    await edit.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel(copy[language].label, { exact: true })).toBeFocused();
    await expect(dialog.getByLabel(copy[language].label, { exact: true })).toHaveValue(label);
    const box = await dialog.boundingBox();
    if (!box) throw new Error('Venue modal is not rendered');
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(321);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(641);
    for (const key of ['Shift+Tab', 'Tab', 'Tab', 'Tab']) {
      await page.keyboard.press(key);
      await expect.poll(() => dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(edit).toBeFocused();
  });
}
