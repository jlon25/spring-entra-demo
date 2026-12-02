import { expect, test, type Locator, type Page, type Response } from '@playwright/test';

const username = process.env['DEV_IDENTITY_USERNAME'] ?? 'local-user';
const password = process.env['DEV_IDENTITY_PASSWORD'];
if (!password) throw new Error('Configure disposable development credentials for browser tests.');

const copy = {
  fr: {
    heading: 'Langues', settings: 'Paramètres', create: 'Nouvelle langue', editTitle: 'Modifier une langue',
    code: 'Code', tag: 'Indicatif linguistique (facultatif)', de: 'Libellé allemand',
    fr: 'Libellé français', it: 'Libellé italien', save: 'Enregistrer', cancel: 'Annuler', close: 'Fermer'
  },
  de: {
    heading: 'Sprachen', settings: 'Einstellungen', create: 'Neue Sprache', editTitle: 'Sprache bearbeiten',
    code: 'Code', tag: 'Sprachkennzeichen (optional)', de: 'Deutsche Bezeichnung',
    fr: 'Französische Bezeichnung', it: 'Italienische Bezeichnung', save: 'Speichern', cancel: 'Abbrechen', close: 'Schließen'
  },
  it: {
    heading: 'Lingue', settings: 'Impostazioni', create: 'Nuova lingua', editTitle: 'Modifica lingua',
    code: 'Codice', tag: 'Indicativo linguistico (facoltativo)', de: 'Denominazione tedesca',
    fr: 'Denominazione francese', it: 'Denominazione italiana', save: 'Salva', cancel: 'Annulla', close: 'Chiudi'
  }
} as const;
type Language = keyof typeof copy;
type Labels = { de: string; fr: string; it: string };

function editName(language: Language, code: string): string {
  return language === 'de' ? code + ' bearbeiten' : language === 'it' ? 'Modifica ' + code : 'Modifier ' + code;
}
function detailsName(language: Language, code: string): string {
  return language === 'de' ? 'Details zu ' + code : language === 'it' ? 'Dettagli di ' + code : 'Détails de ' + code;
}
function languageRow(page: Page, code: string): Locator {
  return page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: code, exact: true }) });
}
function uniqueCode(prefix: string): string {
  return prefix + '_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
}
async function login(page: Page): Promise<void> {
  await page.goto('/login');
  await page.locator('#language').selectOption('fr');
  await page.getByLabel('Nom d’utilisateur', { exact: true }).fill(username);
  await page.getByLabel('Mot de passe', { exact: true }).fill(password!);
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Accueil', exact: true })).toBeVisible();
}
async function openLanguages(page: Page, language: Language = 'fr'): Promise<void> {
  await page.getByRole('button', { name: copy[language].settings, exact: true }).click();
  await page.getByRole('link', { name: copy[language].heading, exact: true }).click();
  await expect(page).toHaveURL(/\/langues$/);
  await expect(page.getByRole('heading', { name: copy[language].heading, exact: true })).toBeVisible();
}
function writeResponse(page: Page, method: 'POST' | 'PUT'): Promise<Response> {
  return page.waitForResponse(response => response.request().method() === method
    && /^\/api\/languages(?:\/[^/]+)?$/.test(new URL(response.url()).pathname));
}
async function fillLabels(dialog: Locator, labels: Labels, language: Language = 'fr'): Promise<void> {
  await dialog.getByLabel(copy[language].de, { exact: true }).fill(labels.de);
  await dialog.getByLabel(copy[language].fr, { exact: true }).fill(labels.fr);
  await dialog.getByLabel(copy[language].it, { exact: true }).fill(labels.it);
}
async function createLanguage(page: Page, code: string, labels: Labels): Promise<Response> {
  await page.getByRole('button', { name: copy.fr.create, exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(copy.fr.code, { exact: true }).fill(code);
  await dialog.getByLabel(copy.fr.tag, { exact: true }).fill('fr');
  await fillLabels(dialog, labels);
  const response = writeResponse(page, 'POST');
  await dialog.getByRole('button', { name: copy.fr.save, exact: true }).click();
  const created = await response;
  expect(created.status()).toBe(201);
  await expect(languageRow(page, code)).toContainText(labels.fr);
  return created;
}

// These journeys use the real local login, signed JWTs, API and PostgreSQL.
// Only fictitious catalogue entries are written; no API responses are mocked.
test('opens the restored catalogue from settings and translates the selected seed labels', async ({ page }) => {
  await login(page);
  await openLanguages(page);
  const first = languageRow(page, 'L001');
  const last = languageRow(page, 'L087');
  for (const language of ['fr', 'de', 'it'] as const) {
    await page.locator('#language').selectOption(language);
    await expect(page.locator('html')).toHaveAttribute('lang', language);
    await expect(page.getByRole('heading', { name: copy[language].heading, exact: true })).toBeVisible();
    await expect(first).toContainText({ fr: 'Albanais (Kosovo)', de: 'Albanisch (Kosovo)', it: 'Albanese (Kosovo)' }[language]);
    await expect(last).toContainText({ fr: 'Yoruba (Nigéria)', de: 'Yoruba (Nigeria)', it: 'Yoruba (Nigeria)' }[language]);
  }
  await page.reload();
  await expect(page.locator('#language')).toHaveValue('it');
  await expect(first).toContainText('Albanese (Kosovo)');
  await expect(page.getByRole('button', { name: /Supprimer|Löschen|Elimina/ })).toHaveCount(0);
});

test('creates and edits all three translations while preserving the identifier and immutable code', async ({ page }) => {
  const code = uniqueCode('TEST_LANG');
  const labels = { de: 'Fiktive Sprache ' + code, fr: 'Langue fictive ' + code, it: 'Lingua fittizia ' + code };
  await login(page);
  await openLanguages(page);
  const created = await createLanguage(page, code, labels);
  const original = await created.json();
  expect(original.version).toBe(0);
  expect(original.code).toBe(code);
  expect(original.labels).toEqual(labels);
  expect(Object.keys(created.request().postDataJSON()).sort()).toEqual(['code', 'labels', 'languageTag']);
  await page.getByRole('button', { name: editName('fr', code), exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveAccessibleName(copy.fr.editTitle);
  await expect(dialog.getByLabel(copy.fr.code, { exact: true })).toHaveValue(code);
  await expect(dialog.getByLabel(copy.fr.code, { exact: true })).not.toBeEditable();
  const updatedLabels = { de: labels.de + ' geändert', fr: labels.fr + ' modifiée', it: labels.it + ' modificata' };
  await fillLabels(dialog, updatedLabels);
  await dialog.getByLabel(copy.fr.tag, { exact: true }).fill('');
  const update = writeResponse(page, 'PUT');
  await dialog.getByRole('button', { name: copy.fr.save, exact: true }).click();
  const saved = await update;
  expect(saved.status()).toBe(200);
  const current = await saved.json();
  expect(current.id).toBe(original.id);
  expect(current.code).toBe(code);
  expect(current.version).toBe(1);
  expect(current.languageTag).toBeNull();
  expect(current.labels).toEqual(updatedLabels);
  expect(Object.keys(saved.request().postDataJSON()).sort()).toEqual(['labels', 'languageTag', 'version']);
  for (const language of ['fr', 'de', 'it'] as const) {
    await page.locator('#language').selectOption(language);
    await expect(languageRow(page, code)).toContainText(updatedLabels[language]);
  }
  await page.reload();
  await expect(languageRow(page, code)).toContainText(updatedLabels.it);
  await page.getByRole('button', { name: detailsName('it', code), exact: true }).click();
  await expect(page.getByRole('dialog').getByLabel(copy.it.fr, { exact: true })).toHaveValue(updatedLabels.fr);
  await expect(page.getByRole('dialog').getByRole('button', { name: copy.it.save, exact: true })).toHaveCount(0);
});

test('rejects invalid code, labels and language metadata locally before any write', async ({ page }) => {
  let writes = 0;
  page.on('request', request => {
    if (['POST', 'PUT'].includes(request.method()) && new URL(request.url()).pathname.startsWith('/api/languages')) writes++;
  });
  await login(page);
  await openLanguages(page);
  await page.getByRole('button', { name: copy.fr.create, exact: true }).click();
  const dialog = page.getByRole('dialog');
  const code = dialog.getByLabel(copy.fr.code, { exact: true });
  const tag = dialog.getByLabel(copy.fr.tag, { exact: true });
  const de = dialog.getByLabel(copy.fr.de, { exact: true });
  const fr = dialog.getByLabel(copy.fr.fr, { exact: true });
  const cases = [
    { field: code, value: 'bad code' },
    { field: de, value: '   ' },
    { field: fr, value: 'x'.repeat(161) },
    { field: tag, value: 'fr-FR' }
  ];
  for (const scenario of cases) {
    await code.fill('VALID_TEST_LANGUAGE');
    await tag.fill('fr');
    await fillLabels(dialog, { de: 'Fiktive Sprache', fr: 'Langue fictive', it: 'Lingua fittizia' });
    await scenario.field.fill(scenario.value);
    await dialog.getByRole('button', { name: copy.fr.save, exact: true }).click();
    await expect(scenario.field).toHaveAttribute('aria-invalid', 'true');
    await expect(dialog).toBeVisible();
  }
  expect(writes).toBe(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('explains a duplicate code without blocking a corrected creation as a stale-version conflict', async ({ page }) => {
  const code = uniqueCode('DUP_LANG');
  const labels = { de: 'Fiktiv doppelt', fr: 'Fictive doublon', it: 'Fittizia duplicata' };
  await login(page);
  await openLanguages(page);
  await createLanguage(page, code, labels);
  await page.getByRole('button', { name: copy.fr.create, exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(copy.fr.code, { exact: true }).fill(code);
  await fillLabels(dialog, labels);
  const refused = writeResponse(page, 'POST');
  await dialog.getByRole('button', { name: copy.fr.save, exact: true }).click();
  expect((await refused).status()).toBe(409);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Recharger la version actuelle', exact: true })).toHaveCount(0);
  await dialog.getByLabel(copy.fr.code, { exact: true }).fill(code + '_N');
  const retry = writeResponse(page, 'POST');
  await dialog.getByRole('button', { name: copy.fr.save, exact: true }).click();
  expect((await retry).status()).toBe(201);
  await expect(languageRow(page, code + '_N')).toContainText(labels.fr);
});

test('keeps a conflicted draft until explicit reload, then preserves the latest translations when reapplying the intended change', async ({ page }) => {
  const code = uniqueCode('CAS_LANG');
  const labels = { de: 'Fiktiv vorher', fr: 'Fictive avant', it: 'Fittizia prima' };
  await login(page);
  await openLanguages(page);
  await createLanguage(page, code, labels);
  await page.getByRole('button', { name: editName('fr', code), exact: true }).click();
  const second = await page.context().newPage();
  try {
    await login(second);
    await openLanguages(second);
    await second.getByRole('button', { name: editName('fr', code), exact: true }).click();
    await page.getByRole('dialog').getByLabel(copy.fr.de, { exact: true }).fill('Fiktive erste Änderung');
    const first = writeResponse(page, 'PUT');
    await page.getByRole('dialog').getByRole('button', { name: copy.fr.save, exact: true }).click();
    expect((await first).status()).toBe(200);
    const dialog = second.getByRole('dialog');
    await dialog.getByLabel(copy.fr.fr, { exact: true }).fill('Fictive brouillon conservé');
    let puts = 0;
    second.on('request', request => {
      if (request.method() === 'PUT' && new URL(request.url()).pathname.startsWith('/api/languages/')) puts++;
    });
    const stale = writeResponse(second, 'PUT');
    await dialog.getByRole('button', { name: copy.fr.save, exact: true }).click();
    expect((await stale).status()).toBe(409);
    await expect(dialog.getByLabel(copy.fr.fr, { exact: true })).toHaveValue('Fictive brouillon conservé');
    await expect(dialog.getByRole('button', { name: copy.fr.save, exact: true })).toBeDisabled();
    const reloaded = second.waitForResponse(response => response.request().method() === 'GET'
      && /^\/api\/languages\/[^/]+$/.test(new URL(response.url()).pathname));
    await dialog.getByRole('button', { name: 'Recharger la version actuelle', exact: true }).click();
    expect((await reloaded).status()).toBe(200);
    // Explicitly reloading discards the stale draft and displays the whole
    // current representation, so an independent translation is not overwritten.
    await expect(dialog.getByLabel(copy.fr.de, { exact: true })).toHaveValue('Fiktive erste Änderung');
    await expect(dialog.getByLabel(copy.fr.fr, { exact: true })).toHaveValue(labels.fr);
    await expect(dialog.getByLabel(copy.fr.it, { exact: true })).toHaveValue(labels.it);
    await expect(dialog.getByRole('button', { name: copy.fr.save, exact: true })).toBeEnabled();
    expect(puts).toBe(1);
    await dialog.getByLabel(copy.fr.fr, { exact: true }).fill('Fictive brouillon conservé');
    const retried = writeResponse(second, 'PUT');
    await dialog.getByRole('button', { name: copy.fr.save, exact: true }).click();
    const saved = await retried;
    expect(saved.status()).toBe(200);
    expect(saved.request().postDataJSON().version).toBe(1);
    const persisted = await saved.json();
    expect(persisted.version).toBe(2);
    expect(persisted.labels).toEqual({ de: 'Fiktive erste Änderung', fr: 'Fictive brouillon conservé', it: labels.it });
    await second.reload();
    await expect(languageRow(second, code)).toContainText('Fictive brouillon conservé');
  } finally { await second.close(); }
});

test('keeps catalogue data and named actions usable on mobile in all three languages', async ({ page }) => {
  await login(page);
  await openLanguages(page);
  for (const width of [320, 390, 768, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const language of ['fr', 'de', 'it'] as const) {
      await page.locator('#language').selectOption(language);
      const row = languageRow(page, 'L001');
      await expect(row).toContainText({ fr: 'Albanais (Kosovo)', de: 'Albanisch (Kosovo)', it: 'Albanese (Kosovo)' }[language]);
      const details = page.getByRole('button', { name: detailsName(language, 'L001'), exact: true });
      const edit = page.getByRole('button', { name: editName(language, 'L001'), exact: true });
      if (width <= 640) {
        for (const control of [details, edit]) {
          await control.scrollIntoViewIfNeeded();
          const box = await control.boundingBox();
          if (!box) throw new Error('Language action is not rendered');
          expect(box.width).toBeGreaterThanOrEqual(44);
          expect(box.height).toBeGreaterThanOrEqual(44);
          await expect(control.locator('svg')).toHaveAttribute('aria-hidden', 'true');
          await expect(control.locator('svg')).toHaveAttribute('focusable', 'false');
        }
        const a = await details.boundingBox(), b = await edit.boundingBox();
        if (!a || !b) throw new Error('Language actions have no geometry');
        expect(Math.max(b.x - a.x - a.width, a.x - b.x - b.width,
          b.y - a.y - a.height, a.y - b.y - b.height)).toBeGreaterThanOrEqual(7);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
    }
  }
  await page.setViewportSize({ width: 320, height: 640 });
  await page.locator('#language').selectOption('fr');
  const details = page.getByRole('button', { name: detailsName('fr', 'L001'), exact: true });
  await details.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: copy.fr.close, exact: true })).toBeFocused();
  for (const key of ['Shift+Tab', 'Tab', 'Tab', 'Tab']) {
    await page.keyboard.press(key);
    await expect.poll(() => dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
  }
  const box = await dialog.boundingBox();
  if (!box) throw new Error('Language dialog is not rendered');
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(321);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(641);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(details).toBeFocused();
  const edit = page.getByRole('button', { name: editName('fr', 'L001'), exact: true });
  await edit.focus();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(edit).toBeFocused();
});

test('manages bases, geographic regions and versioned variants with independent activation', async ({ page }) => {
  await login(page);
  await openLanguages(page);
  const baseCode = uniqueCode('BASE');
  const regionCode = uniqueCode('REGION');
  const variantCode = uniqueCode('VARIANT');
  const labels = { de: 'Fiktive geografische Zuordnung', fr: 'Association géographique fictive', it: 'Associazione geografica fittizia' };
  async function createReference(tab: string, button: string, route: string, code: string) {
    await page.getByRole('button', { name: tab, exact: true }).click();
    await page.getByRole('button', { name: button, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Code', { exact: true }).fill(code);
    await fillLabels(dialog, labels);
    await expect(dialog.locator('#language-tag')).toHaveCount(0);
    const response = page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname === route);
    await dialog.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    const saved = await response;
    expect(saved.status()).toBe(201);
    await expect(languageRow(page, code)).toBeVisible();
    return saved.json();
  }
  const base = await createReference('Langues de base', 'Nouvelle langue de base', '/api/language-bases', baseCode);
  const region = await createReference('Régions géographiques', 'Nouvelle région géographique', '/api/geographic-regions', regionCode);
  await page.getByRole('button', { name: editName('fr', regionCode), exact: true }).click();
  await expect(page.getByRole('dialog').getByLabel('Code', { exact: true })).not.toBeEditable();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Variantes linguistiques', exact: true }).click();
  await page.getByRole('button', { name: 'Nouvelle langue', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Code', { exact: true }).fill(variantCode);
  await fillLabels(dialog, labels);
  await dialog.locator('#create-base').selectOption(base.id);
  await dialog.locator('#create-region').selectOption(region.id);
  const createdResponse = writeResponse(page, 'POST');
  await dialog.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  const created = await (await createdResponse).json();
  expect(created.languageId).toBe(base.id);
  expect(created.regionId).toBe(region.id);
  expect(created.effectiveActive).toBe(true);

  async function changeStatus(code: string, action: 'Activer' | 'Désactiver', route: string) {
    await page.getByRole('button', { name: action + ' ' + code, exact: true }).click();
    const response = page.waitForResponse(r => r.request().method() === 'PUT' && new URL(r.url()).pathname === route);
    await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer', exact: true }).click();
    const saved = await response;
    expect(saved.status()).toBe(200);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    return saved.json();
  }
  await page.getByRole('button', { name: 'Langues de base', exact: true }).click();
  await changeStatus(baseCode, 'Désactiver', '/api/language-bases/' + base.id + '/status');
  await expect(languageRow(page, baseCode)).toHaveCount(0);
  await page.getByRole('button', { name: 'Variantes linguistiques', exact: true }).click();
  await expect(languageRow(page, variantCode)).toHaveCount(0);
  await page.locator('#language-filter').selectOption('inactive');
  await expect(languageRow(page, variantCode)).toContainText('Inactif');
  await changeStatus(variantCode, 'Désactiver', '/api/languages/' + created.id + '/status');
  const reactivated = await changeStatus(variantCode, 'Activer', '/api/languages/' + created.id + '/status');
  expect(reactivated.active).toBe(true);
  expect(reactivated.effectiveActive).toBe(false);
  await page.getByRole('button', { name: 'Associer ' + variantCode + ' à une langue de base et une région', exact: true }).click();
  await expect(dialog.locator('#association-base option[value="' + base.id + '"]')).toBeDisabled();
  await expect(dialog).toContainText('sa langue de base sont actives');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Langues de base', exact: true }).click();
  await page.locator('#language-filter').selectOption('inactive');
  await changeStatus(baseCode, 'Activer', '/api/language-bases/' + base.id + '/status');
  await page.getByRole('button', { name: 'Variantes linguistiques', exact: true }).click();
  await expect(languageRow(page, variantCode)).toBeVisible();
  await page.getByRole('button', { name: 'Associer ' + variantCode + ' à une langue de base et une région', exact: true }).click();
  await dialog.locator('#association-region').selectOption('');
  const associated = page.waitForResponse(r => r.request().method() === 'PUT' && new URL(r.url()).pathname.endsWith('/association'));
  await dialog.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  const updated = await (await associated).json();
  expect(updated.languageId).toBe(base.id);
  expect(updated.regionId).toBeNull();

  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const language of ['fr', 'de', 'it'] as const) {
      await page.locator('#language').selectOption(language);
      const row = languageRow(page, variantCode);
      await expect(row).toContainText(labels[language]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
      for (const button of await row.getByRole('button').all()) {
        const box = await button.boundingBox();
        expect(box).not.toBeNull();
        if (width <= 640) {
          expect(box!.width).toBeGreaterThanOrEqual(44);
          expect(box!.height).toBeGreaterThanOrEqual(44);
        }
      }
    }
  }
});
