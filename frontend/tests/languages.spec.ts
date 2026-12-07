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
  return language === 'de' ? code + ' anzeigen' : language === 'it' ? 'Mostra ' + code : 'Afficher ' + code;
}
function languageRow(page: Page, code: string): Locator {
  return page.getByRole('row').filter({ has: page.getByRole('button', { name: detailsName('fr', code), exact: true }) });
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

// Real local login, signed JWTs, API and PostgreSQL; fictitious persistent references only.
test('creates associations from existing references and follows translated reference changes', async ({ page }) => {
  await login(page); await openLanguages(page);
  let inspecting = false;
  let detailWrites = 0;
  page.on('request', request => {
    if (inspecting && request.method() !== 'GET' && new URL(request.url()).pathname.startsWith('/api/')) detailWrites++;
  });
  const labels = { de: 'Fiktive Sprache ' + uniqueCode('DE'), fr: 'Langue fictive ' + uniqueCode('FR'), it: 'Lingua fittizia ' + uniqueCode('IT') };
  async function reference(tab: string, button: string, path: string, translations: Labels) {
    await page.getByRole('tab', { name: tab, exact: true }).click();
    await page.getByRole('button', { name: 'Nouveau', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Code', { exact: true }).fill(uniqueCode('REF'));
    await fillLabels(dialog, translations);
    const response = page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname === path);
    await dialog.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    const result = await response; expect(result.status()).toBe(201);
    await expect(dialog).toHaveCount(0); return result.json();
  }
  async function inspectReference(tab: string, code: string, translations: Labels, count: number) {
    await page.getByRole('tab', { name: tab, exact: true }).click();
    const show = page.getByRole('button', { name: detailsName('fr', translations.fr), exact: true });
    inspecting = true;
    await show.click();
    const details = page.getByRole('dialog');
    await expect(details.locator('input, textarea')).toHaveCount(count);
    await expect(details.getByLabel('Code', { exact: true })).toHaveValue(code);
    for (const language of ['de', 'fr', 'it'] as const) {
      await expect(details.getByLabel(copy.fr[language], { exact: true })).toHaveValue(translations[language]);
    }
    for (const field of await details.locator('input, textarea').all()) {
      await expect(field).toHaveAttribute('readonly', ''); await expect(field).toBeEnabled();
    }
    await expect(details.locator('button[type="submit"], select')).toHaveCount(0);
    await page.keyboard.press('Escape'); await expect(show).toBeFocused();
    inspecting = false; expect(detailWrites).toBe(0);
  }
  const base = await reference('Langues', 'Nouvelle langue de base', '/api/language-bases', labels);
  const regionLabels = { de: 'Region', fr: 'Région', it: 'Regione' };
  const region = await reference('Régions', 'Nouvelle région géographique', '/api/geographic-regions', regionLabels);
  await inspectReference('Langues', base.code, labels, 5);
  await inspectReference('Régions', region.code, regionLabels, 4);
  await page.getByRole('tab', { name: 'Associations langue–région', exact: true }).click();
  const create = page.getByRole('button', { name: 'Nouveau', exact: true });
  await create.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('input, textarea')).toHaveCount(0);
  await expect(dialog.locator('select')).toHaveCount(2);
  await dialog.locator('#association-base').selectOption(base.id);
  await dialog.locator('#association-region').selectOption(region.id);
  await expect(dialog).toContainText(labels.fr + ' (' + regionLabels.fr + ')');
  const response = writeResponse(page, 'POST');
  await dialog.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  const result = await response; expect(result.status()).toBe(201);
  expect(result.request().postDataJSON()).toEqual({ languageId: base.id, regionId: region.id });
  const created = await result.json();
  await expect(dialog).toHaveCount(0);
  const row = page.getByRole('row').filter({ hasText: labels.fr + ' (' + regionLabels.fr + ')' });
  await expect(row).toBeVisible();
  const edit = row.getByRole('button', { name: 'Modifier ' + labels.fr + ' (' + regionLabels.fr + ')', exact: true });
  await edit.click();
  await expect(dialog.locator('#association-base')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Annuler', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(edit).toBeFocused();
  await edit.click();
  await dialog.locator('#association-region').selectOption('');
  const associated = page.waitForResponse(r => r.request().method() === 'PUT' && new URL(r.url()).pathname.endsWith('/association'));
  await dialog.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  const updated = await (await associated).json();
  expect(updated.id).toBe(created.id); expect(updated.code).toBe(created.code);
  expect(updated.regionId).toBeNull(); expect(updated.labels).toEqual(labels);
  await expect(dialog).toHaveCount(0);

  await page.getByRole('tab', { name: 'Langues', exact: true }).click();
  await page.getByRole('button', { name: 'Modifier ' + base.code, exact: true }).click();
  const renamed = { de: labels.de + ' geändert', fr: labels.fr + ' modifiée', it: labels.it + ' modificata' };
  await fillLabels(dialog, renamed);
  const changedBase = page.waitForResponse(r => r.request().method() === 'PUT' && new URL(r.url()).pathname === '/api/language-bases/' + base.id);
  await dialog.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  expect((await changedBase).status()).toBe(200); await expect(dialog).toHaveCount(0);
  await page.getByRole('tab', { name: 'Associations langue–région', exact: true }).click();
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const language of ['fr', 'de', 'it'] as const) {
      await page.locator('#language').selectOption(language);
      const translated = page.getByRole('row').filter({ has: page.getByRole('button', { name: detailsName(language, renamed[language]), exact: true }) });
      await expect(translated).toContainText(renamed[language]);
      await expect(page.getByRole('columnheader')).toHaveCount(width <= 640 ? 2 : 4);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
      if (width >= 1440) {
        const boxes = await Promise.all((await translated.getByRole('button').all()).map(button => button.boundingBox()));
        expect(boxes.every(box => box && Math.abs(box.y - boxes[0]!.y) <= 1)).toBe(true);
      }
      for (const button of await translated.getByRole('button').all()) {
        const box = await button.boundingBox(); expect(box).not.toBeNull();
        if (width <= 640) { expect(box!.width).toBeGreaterThanOrEqual(44); expect(box!.height).toBeGreaterThanOrEqual(44); }
      }
    }
  }
  await page.locator('#language').selectOption('fr');
  const currentRow = page.getByRole('row').filter({ hasText: renamed.fr });
  async function status(action: string) {
    await currentRow.getByRole('button', { name: action + ' ' + renamed.fr, exact: true }).click();
    const changed = page.waitForResponse(r => r.request().method() === 'PUT' && new URL(r.url()).pathname.endsWith('/status'));
    await dialog.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    expect((await changed).status()).toBe(200); await expect(dialog).toHaveCount(0);
  }
  await status('Désactiver'); await expect(currentRow).toHaveCount(0);
  await page.locator('#language-filter').selectOption('inactive');
  await status('Activer'); await page.locator('#language-filter').selectOption('active');
  await expect(currentRow).toBeVisible();
  await currentRow.getByRole('button', { name: detailsName('fr', renamed.fr), exact: true }).click();
  for (const language of ['de', 'fr', 'it'] as const) await expect(dialog.getByLabel(copy.fr[language], { exact: true })).toHaveValue(renamed[language]);
  const fields = dialog.locator('input, textarea');
  expect(await fields.count()).toBeGreaterThanOrEqual(2);
  for (const field of await fields.all()) {
    await expect(field).toHaveAttribute('readonly', '');
    await expect(field).toBeEnabled();
    await expect(field).toHaveAccessibleName(/.+/);
    expect(await field.inputValue()).not.toBe('');
  }
  await expect(dialog.locator('select, button[type="submit"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  const longLabels = { de: 'D'.repeat(160), fr: 'F'.repeat(160), it: 'I'.repeat(160) };
  const longBase = await reference('Langues', 'Nouvelle langue de base', '/api/language-bases', longLabels);
  const longRegion = await reference('Régions', 'Nouvelle région géographique', '/api/geographic-regions', longLabels);
  await page.getByRole('tab', { name: 'Associations langue–région', exact: true }).click();
  await create.click();
  await dialog.locator('#association-base').selectOption(longBase.id);
  await dialog.locator('#association-region').selectOption(longRegion.id);
  const longResponse = writeResponse(page, 'POST');
  await dialog.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  expect((await longResponse).status()).toBe(201);
  await expect(dialog).toHaveCount(0);
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const language of ['fr', 'de', 'it'] as const) {
      await page.locator('#language').selectOption(language);
      const composed = longLabels[language] + ' (' + longLabels[language] + ')';
      inspecting = true;
      const show = page.getByRole('button', { name: detailsName(language, composed), exact: true });
      await show.click();
      await expect(dialog.getByLabel(copy[language][language], { exact: true })).toHaveValue(composed);
      for (const field of await dialog.locator('input, textarea').all()) {
        await expect(field).toHaveAttribute('readonly', '');
        await expect(field).toBeEnabled();
        await expect(field).toHaveAccessibleName(/.+/);
      }
      await expect(dialog.locator('select, button[type="submit"]')).toHaveCount(0);
      const close = dialog.getByRole('button', { name: copy[language].close, exact: true });
      await expect(dialog.getByRole('heading', { level: 2 })).toBeFocused();
      await expect(dialog.getByRole('heading', { level: 2 })).toBeInViewport();
      await expect(dialog.locator('textarea').first()).toBeInViewport();
      await page.keyboard.press('Shift+Tab'); await expect(close).toBeFocused();
      await page.keyboard.press('Escape'); await expect(show).toBeFocused();
      await show.click();
      await expect(dialog.getByRole('heading', { level: 2 })).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(dialog.locator('textarea').first()).toBeFocused();
      await page.keyboard.press('Shift+Tab'); await expect(close).toBeFocused();
      await close.scrollIntoViewIfNeeded();
      await expect(close).toBeInViewport();
      expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
      await page.keyboard.press('Escape'); await expect(show).toBeFocused();
      inspecting = false; expect(detailWrites).toBe(0);
    }
  }
});

test('uses manual keyboard tabs, stable panel relationships and locks tabs during a dialog', async ({ page }) => {
  await login(page); await openLanguages(page);
  const tabs = page.getByRole('tab');
  await expect(tabs).toHaveCount(3);
  await tabs.nth(0).focus();
  await page.keyboard.press('ArrowRight');
  await expect(tabs.nth(1)).toBeFocused();
  await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('End'); await expect(tabs.nth(2)).toBeFocused();
  await page.keyboard.press('Home'); await expect(tabs.nth(0)).toBeFocused();
  await page.keyboard.press('ArrowLeft'); await expect(tabs.nth(2)).toBeFocused();
  await page.keyboard.press('Enter'); await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
  await expect(tabs.nth(2)).toHaveAttribute('aria-disabled', 'false');
  await expect(tabs.nth(2)).toBeFocused();
  await page.keyboard.press('ArrowLeft'); await expect(tabs.nth(1)).toBeFocused();
  await page.keyboard.press(' ');
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(tabs.nth(1)).toHaveAttribute('aria-disabled', 'false');
  await expect(tabs.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
  await expect(tabs.nth(2)).toHaveAttribute('aria-disabled', 'false');
  await expect(page.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'catalogue-tab-regions');
  await page.getByRole('button', { name: 'Nouveau', exact: true }).click();
  await expect(tabs.nth(0)).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Nouveau', exact: true })).toBeFocused();
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const language of ['fr', 'de', 'it']) {
      await page.locator('#language').selectOption(language);
      for (const tab of await tabs.all()) {
        await tab.focus(); await page.keyboard.press('Enter');
        await expect(tab).toHaveAttribute('aria-selected', 'true');
        await expect(tab).toHaveAttribute('aria-disabled', 'false');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
      }
    }
  }
});
