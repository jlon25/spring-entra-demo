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
  await page.getByRole('button', { name: 'Paramètres', exact: true }).click();
  await page.getByRole('link', { name: 'Lieu d’audition', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Lieux d’audition', exact: true })).toBeVisible();
}

function writeResponse(page: Page, method: 'POST' | 'PUT'): Promise<Response> {
  return page.waitForResponse(response => response.request().method() === method
    && /^\/api\/hearing-venues(?:\/[^/]+(?:\/status)?)?$/.test(new URL(response.url()).pathname));
}

async function createVenue(page: Page, label: string): Promise<Response> {
  await page.getByRole('button', { name: 'Nouveau', exact: true }).click();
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
  expect(Object.keys(initial).sort()).toEqual(['active', 'id', 'label', 'statusChanges', 'version']);
  expect(initial.version).toBe(0);
  expect(initial.active).toBe(true);
  expect(initial.statusChanges).toEqual([]);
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
  await page.getByRole('button', { name: 'Nouveau', exact: true }).click();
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

// Use the same Swiss calendar day as the backend. UTC arithmetic on an ISO
// calendar date avoids shifting a date when the browser/runner timezone differs.
function swissDate(daysFromToday = 0): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const value = (type: string) => parts.find(part => part.type === type)!.value;
  const date = new Date(Date.UTC(Number(value('year')), Number(value('month')) - 1,
    Number(value('day')) + daysFromToday));
  return date.toISOString().slice(0, 10);
}

function statusResponse(page: Page): Promise<Response> {
  return page.waitForResponse(response => response.request().method() === 'PUT'
    && /^\/api\/hearing-venues\/[^/]+\/status$/.test(new URL(response.url()).pathname));
}

async function venueAtDate(page: Page, id: string, onDate: string) {
  // Credentials remain inside the page. Only the venue response is returned:
  // no Bearer token is passed to a Node assertion, output, fixture or trace.
  return page.evaluate(async ({ venueId, date }) => {
    const stored = sessionStorage.getItem('auditions.auth.session.v1');
    if (!stored) throw new Error('The real local login session is required.');
    const session = JSON.parse(stored) as { token: string };
    const response = await fetch('/api/hearing-venues/' + encodeURIComponent(venueId)
      + '?onDate=' + encodeURIComponent(date), {
        headers: { Authorization: 'Bearer ' + session.token }
      });
    const data = await response.json() as {
      id: string; active: boolean; version: number;
      statusChanges: { effectiveDate: string; active: boolean }[];
    };
    return { status: response.status, data };
  }, { venueId: id, date: onDate });
}

async function setStatus(page: Page, label: string, active: boolean, date: string): Promise<Response> {
  await page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: label, exact: true }) }).getByRole('button', { name: /^(Désactiver|Activer) / }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.locator('#venue-status-choice').selectOption(active ? 'active' : 'inactive');
  await dialog.getByLabel('Date d’effet', { exact: true }).fill(date);
  const response = statusResponse(page);
  await dialog.getByRole('button', {
    name: active ? 'Confirmer la réactivation' : 'Confirmer la désactivation', exact: true
  }).click();
  const saved = await response;
  expect(saved.status()).toBe(200);
  await expect(dialog).toBeHidden();
  return saved;
}

const copy = {
  de: {
    heading: 'Anhörungsorte', create: 'Neu', label: 'Bezeichnung',
    date: 'Wirksamkeitsdatum', cancel: 'Abbrechen'
  },
  it: {
    heading: 'Luoghi di audizione', create: 'Nuovo', label: 'Denominazione',
    date: 'Data di decorrenza', cancel: 'Annulla'
  }
} as const;

for (const language of ['de', 'it'] as const) {
  test('keeps three named venue actions and dated modal keyboard access usable at 320px in ' + language, async ({ page }) => {
    const label = 'Fictitious-venue-' + language + '-' + Date.now() + '-' + 'LongWord'.repeat(6);
    await login(page);
    await openVenues(page);
    await createVenue(page, label);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.locator('#language').selectOption(language);
    await expect(page.locator('html')).toHaveAttribute('lang', language);
    await expect(page.getByRole('heading', { name: copy[language].heading, exact: true })).toBeVisible();
    const edit = page.getByRole('button', {
      name: language === 'de' ? label + ' bearbeiten' : 'Modifica ' + label, exact: true
    });
    const deactivate = page.getByRole('button', {
      name: language === 'de' ? label + ' deaktivieren' : 'Disattiva ' + label, exact: true
    });
    const show = page.getByRole('button', {
      name: language === 'de' ? label + ' anzeigen' : 'Mostra ' + label, exact: true
    });
    const actions = [show, edit, deactivate];
    for (const control of [...actions, page.getByRole('button', { name: copy[language].create, exact: true })]) {
      await control.scrollIntoViewIfNeeded();
      const box = await control.boundingBox();
      if (!box) throw new Error('Venue touch action is not rendered');
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() =>
      document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1
    )).toBe(true);
    for (const action of actions) {
      await expect(action.locator('svg')).toHaveAttribute('aria-hidden', 'true');
      await expect(action.locator('svg')).toHaveAttribute('focusable', 'false');
    }
    const boxes = await Promise.all(actions.map(action => action.boundingBox()));
    for (let first = 0; first < boxes.length; first++) {
      for (let second = first + 1; second < boxes.length; second++) {
        const a = boxes[first];
        const b = boxes[second];
        if (!a || !b) throw new Error('Venue row action is not rendered');
        expect(Math.max(b.x - a.x - a.width, a.x - b.x - b.width,
          b.y - a.y - a.height, a.y - b.y - b.height)).toBeGreaterThanOrEqual(7);
      }
    }
    await edit.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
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
    for (const action of [deactivate]) {
      await page.keyboard.press('Tab');
      await expect(action).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('button', { name: copy[language].cancel, exact: true })).toBeFocused();
      await expect(dialog.getByLabel(copy[language].date, { exact: true })).toBeVisible();
      for (const key of ['Shift+Tab', 'Tab', 'Tab', 'Tab']) {
        await page.keyboard.press(key);
        await expect.poll(() => dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
      }
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(action).toBeFocused();
    }
    await expect(page.getByRole('rowheader', { name: label, exact: true })).toBeVisible();
  });
}

test('confirms a dated deactivation, preserves the venue and reactivates it through the inactive filter', async ({ page }) => {
  const label = 'Fictitious-venue-status-today-' + Date.now();
  let writes = 0;
  let deletes = 0;
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (request.method() === 'PUT' && /^\/api\/hearing-venues\/[^/]+\/status$/.test(path)) writes++;
    if (request.method() === 'DELETE' && path.startsWith('/api/hearing-venues/')) deletes++;
  });
  await login(page);
  await openVenues(page);
  const initial = await (await createVenue(page, label)).json();
  const deactivate = page.getByRole('button', { name: 'Désactiver ' + label, exact: true });
  await deactivate.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Annuler', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(deactivate).toBeFocused();
  await deactivate.click();
  await dialog.getByRole('button', { name: 'Annuler', exact: true }).click();
  expect(writes).toBe(0);
  expect(deletes).toBe(0);

  const today = swissDate();
  const disabled = await setStatus(page, label, false, today);
  expect(disabled.request().postDataJSON()).toEqual({ active: false, effectiveDate: today, version: 0 });
  expect((await disabled.json()).active).toBe(false);
  await expect(page.getByRole('rowheader', { name: label, exact: true })).toBeHidden();
  await page.locator('#venue-filter').selectOption('inactive');
  await expect(page.getByRole('rowheader', { name: label, exact: true })).toBeVisible();
  await page.reload();
  // The filter may reset to active on reload; the stored venue is still present.
  await page.locator('#venue-filter').selectOption('inactive');
  await expect(page.getByRole('rowheader', { name: label, exact: true })).toBeVisible();
  const enabled = await setStatus(page, label, true, today);
  expect(enabled.request().postDataJSON()).toEqual({ active: true, effectiveDate: today, version: 1 });
  const current = await enabled.json();
  expect(current.id).toBe(initial.id);
  expect(current.active).toBe(true);
  expect(current.statusChanges).toEqual([{ effectiveDate: today, active: true }]);
  await expect(page.getByRole('rowheader', { name: label, exact: true })).toBeHidden();
  await page.locator('#venue-filter').selectOption('active');
  await expect(page.getByRole('rowheader', { name: label, exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('rowheader', { name: label, exact: true })).toBeVisible();
  expect(writes).toBe(2);
  expect(deletes).toBe(0);
});

test('schedules a future inactive period and reactivation without changing current availability or losing either date', async ({ page }) => {
  const label = 'Fictitious-venue-future-period-' + Date.now();
  await login(page);
  await openVenues(page);
  const initial = await (await createVenue(page, label)).json();
  const before = swissDate(13);
  const starts = swissDate(14);
  const ends = swissDate(15);
  const disabled = await setStatus(page, label, false, starts);
  expect((await disabled.json()).active).toBe(true);
  await expect(page.getByRole('rowheader', { name: label, exact: true })).toBeVisible();
  const enabled = await setStatus(page, label, true, ends);
  expect(enabled.request().postDataJSON()).toEqual({ active: true, effectiveDate: ends, version: 1 });
  expect((await enabled.json()).statusChanges).toEqual([
    { effectiveDate: starts, active: false }, { effectiveDate: ends, active: true }
  ]);
  await page.reload();
  await expect(page.getByRole('rowheader', { name: label, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Désactiver ' + label, exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('time[datetime="' + starts + '"]')).toBeVisible();
  await expect(dialog.locator('time[datetime="' + ends + '"]')).toBeVisible();
  await page.keyboard.press('Escape');
  for (const [date, active] of [[before, true], [starts, false], [ends, true]] as const) {
    const observed = await venueAtDate(page, initial.id, date);
    expect(observed.status).toBe(200);
    expect(observed.data.id).toBe(initial.id);
    expect(observed.data.active).toBe(active);
    expect(observed.data.statusChanges).toEqual([
      { effectiveDate: starts, active: false }, { effectiveDate: ends, active: true }
    ]);
  }
});

test('refuses a stale dated status change and requires reload plus a fresh confirmation', async ({ page }) => {
  const label = 'Fictitious-venue-stale-status-' + Date.now();
  await login(page);
  await openVenues(page);
  await createVenue(page, label);
  const date = swissDate(20);
  const second = await page.context().newPage();
  try {
    await login(second);
    await openVenues(second);
    await second.getByRole('button', { name: 'Désactiver ' + label, exact: true }).click();
    await second.getByLabel('Date d’effet', { exact: true }).fill(date);
    await page.getByRole('button', { name: 'Modifier ' + label, exact: true }).click();
    await page.getByLabel('Libellé', { exact: true }).fill(label + '-updated');
    const update = writeResponse(page, 'PUT');
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    expect((await update).status()).toBe(200);

    const stale = statusResponse(second);
    await second.getByRole('button', { name: 'Confirmer la désactivation', exact: true }).click();
    const refused = await stale;
    expect(refused.status()).toBe(409);
    expect(refused.request().postDataJSON()).toEqual({ active: false, effectiveDate: date, version: 0 });
    const dialog = second.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Date d’effet', { exact: true })).toHaveValue(date);
    await expect(dialog.getByRole('button', { name: 'Confirmer la désactivation', exact: true })).toBeDisabled();
    const refresh = second.waitForResponse(response => response.request().method() === 'GET'
      && /^\/api\/hearing-venues\/[^/]+$/.test(new URL(response.url()).pathname));
    await second.getByRole('button', { name: 'Recharger la version serveur', exact: true }).click();
    expect((await refresh).status()).toBe(200);
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('#venue-status-warning')).toContainText(label + '-updated');
    await expect(dialog.getByLabel('Date d’effet', { exact: true })).toHaveValue(date);
    await expect(dialog.getByRole('button', { name: 'Annuler', exact: true })).toBeFocused();
    const retry = statusResponse(second);
    await dialog.getByRole('button', { name: 'Confirmer la désactivation', exact: true }).click();
    const saved = await retry;
    expect(saved.status()).toBe(200);
    expect(saved.request().postDataJSON()).toEqual({ active: false, effectiveDate: date, version: 1 });
    await second.reload();
    await expect(second.getByRole('rowheader', { name: label + '-updated', exact: true })).toBeVisible();
  } finally {
    await second.close();
  }
});

test('shows all row details in a read-only dialog and returns keyboard focus', async ({ page }) => {
  let writes = 0;
  page.on('request', request => {
    if (request.method() !== 'GET' && new URL(request.url()).pathname.startsWith('/api/')) writes++;
  });
  await login(page);
  await openVenues(page);
  await expect(page.getByRole('columnheader', { name: 'État', exact: true })).toHaveCount(0);
  await expect(page.getByText('L’état affiché correspond au jour courant en Suisse (Europe/Zurich).', { exact: true })).toHaveCount(0);
  for (const width of [1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const language of ['fr', 'de', 'it'] as const) {
      await page.locator('#language').selectOption(language);
      const actions = page.locator('tbody tr').first().getByRole('button');
      await expect(actions).toHaveCount(3);
      await expect(actions.first()).toHaveAccessibleName(({ fr: /^Afficher /, de: / anzeigen$/, it: /^Mostra / }[language]));
      const boxes = await Promise.all((await actions.all()).map(action => action.boundingBox()));
      expect(boxes.every(box => box && Math.abs(box.y - boxes[0]!.y) <= 1), `${width}px ${language}: ${JSON.stringify(boxes)}`).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
    }
  }
  await page.locator('#language').selectOption('fr');
  const show = page.getByRole('button', { name: /^Afficher / }).first();
  await expect(show).toBeVisible();
  await show.focus(); await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const fields = dialog.locator('input, textarea');
  expect(await fields.count()).toBeGreaterThanOrEqual(2);
  for (const field of await fields.all()) {
    await expect(field).toHaveAttribute('readonly', '');
    await expect(field).toBeEnabled();
    await expect(field).toHaveAccessibleName(/.+/);
    expect(await field.inputValue()).not.toBe('');
  }
  await expect(dialog.locator('select, button[type="submit"]')).toHaveCount(0);
  await expect(dialog.getByRole('heading', { level: 2 })).toBeFocused();
  await expect(dialog.getByRole('heading', { level: 2 })).toBeInViewport();
  await expect(fields.first()).toBeInViewport();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Fermer', exact: true })).toBeFocused();
  await page.keyboard.press('Escape'); await expect(show).toBeFocused();
  await show.click();
  await expect(dialog.getByRole('heading', { level: 2 })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(fields.first()).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Fermer', exact: true })).toBeFocused();
  for (let index = 0; index <= await fields.count(); index++) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape'); await expect(show).toBeFocused();
  expect(writes).toBe(0);
});
