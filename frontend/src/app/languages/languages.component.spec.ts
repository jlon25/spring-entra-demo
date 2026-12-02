import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../auth.service';
import { I18nService, LANGUAGE_STORAGE } from '../i18n/i18n.service';
import { LanguagesComponent } from './languages.component';
import { CatalogueLanguage } from './languages.service';

const path = '/api/languages';
const row: CatalogueLanguage = { id: 'fictitious-language', code: 'TEST', languageTag: null,
  labels: { de: 'Deutsche Bezeichnung', fr: 'Libellé français', it: 'Denominazione italiana' }, version: 2 };
describe('Languages with simulated HTTP responses', () => {
  let http: HttpTestingController;
  const permissions = { hasScope: vi.fn((scope: string) => ['languages.read', 'languages.write'].includes(scope)) };
  beforeEach(() => {
    // State stand-ins; actual dialog focus, keyboard and CSS use browser tests.
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true, value: vi.fn(function(this: HTMLDialogElement) { this.open = true; })
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', {
      configurable: true, value: vi.fn(function(this: HTMLDialogElement) { this.open = false; })
    });
    permissions.hasScope.mockReset().mockImplementation(scope => ['languages.read', 'languages.write'].includes(scope));
    TestBed.configureTestingModule({
      imports: [LanguagesComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AuthService, useValue: permissions },
        { provide: LANGUAGE_STORAGE, useValue: null }]
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { http.verify(); vi.restoreAllMocks(); });
  function component() {
    const fixture = TestBed.createComponent(LanguagesComponent);
    fixture.detectChanges(); http.expectOne(path).flush([row]);
    return { fixture, page: fixture.componentInstance };
  }
  function fill(page: LanguagesComponent) {
    page.form.setValue({ code: 'TEST_NEW', languageTag: '', de: 'Neue Sprache', fr: 'Nouvelle langue', it: 'Nuova lingua' });
  }
  it('does not request data when a direct route lacks read permission', async () => {
    permissions.hasScope.mockReturnValue(false);
    const fixture = TestBed.createComponent(LanguagesComponent);
    fixture.detectChanges(); await fixture.whenStable();
    http.expectNone(path);
    expect(fixture.componentInstance.loadError()).toContain('Vos droits');
    fixture.componentInstance.create();
    expect(fixture.componentInstance.editor()).toBeNull();
  });
  it('shows loading and empty state, then selects the current translation without fetching again', async () => {
    const fixture = TestBed.createComponent(LanguagesComponent);
    fixture.detectChanges(); expect(fixture.componentInstance.loading()).toBe(true);
    http.expectOne(path).flush([]); await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Aucune langue enregistrée.');
    fixture.componentInstance.load(); http.expectOne(path).flush([row]); await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain(row.labels.fr);
    TestBed.inject(I18nService).setLanguage('de'); await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('tbody')?.textContent).toContain(row.labels.de);
    http.expectNone(path);
  });
  it('allows read-only details with all labels but prevents create and edit', async () => {
    permissions.hasScope.mockImplementation(scope => scope === 'languages.read');
    const { fixture, page } = component(); await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[aria-label="Modifier TEST"]')).toBeNull();
    page.create(); page.open(row, 'edit'); expect(page.editor()).toBeNull();
    page.open(row, 'view'); await fixture.whenStable();
    expect(page.form.disabled).toBe(true);
    expect(page.form.getRawValue()).toEqual({ code: 'TEST', languageTag: '', ...row.labels });
    page.save(); http.expectNone(request => request.method !== 'GET');
    expect(fixture.nativeElement.querySelector('dialog')?.textContent).toContain('Détails de la langue');
    expect(fixture.nativeElement.querySelector('dialog button[type="submit"]')).toBeNull();
  });
  it('rejects invalid code, optional tag, missing and overlong labels before writing', () => {
    const { page } = component(); page.create(); fill(page);
    for (const [field, value] of [['code', 'invalid'], ['languageTag', 'FR'], ['de', ' '], ['fr', 'x'.repeat(161)]] as const) {
      fill(page); page.form.controls[field].setValue(value); page.save();
      expect(page.error()).toContain('Vérifiez');
      http.expectNone(request => request.method === 'POST');
    }
  });
  it('distinguishes a duplicate create code and permits correction without version reload', () => {
    const { page } = component(); page.create(); fill(page); page.save();
    http.expectOne(path).flush({}, { status: 409, statusText: 'Conflict' });
    expect(page.error()).toContain('Ce code existe'); expect(page.conflict()).toBe(false);
    page.form.controls.code.setValue('OTHER'); page.save();
    const request = http.expectOne(path); expect(request.request.body.code).toBe('OTHER');
    request.flush({ ...row, code: 'OTHER', version: 0 }); http.expectOne(path).flush([row]);
    expect(page.editor()).toBeNull();
  });
  it('keeps the code disabled, captures the version, and blocks duplicate submission and cancellation during saving', () => {
    const { page } = component(); const mutable = { ...row };
    page.open(mutable, 'edit'); mutable.version = 99;
    expect(page.form.controls.code.disabled).toBe(true); page.form.controls.fr.setValue('Brouillon');
    page.save(); page.save(); page.cancel(); expect(page.editor()).not.toBeNull();
    const request = http.expectOne(path + '/' + row.id);
    expect(request.request.body).toEqual({ languageTag: null, labels: { ...row.labels, fr: 'Brouillon' }, version: 2 });
    request.flush({ ...row, version: 3 }); http.expectOne(path).flush([row]);
  });
  it('preserves a draft on conflict, then explicitly reloads all server fields before a new save', () => {
    const { page } = component(); page.open(row, 'edit'); page.form.controls.fr.setValue('Brouillon');
    page.save(); http.expectOne(path + '/' + row.id).flush({}, { status: 409, statusText: 'Conflict' });
    page.save(); http.expectNone(request => request.method === 'PUT');
    expect(page.form.controls.fr.value).toBe('Brouillon');
    expect(page.error()).toContain('remplacera ce brouillon');
    const server = { ...row, languageTag: 'de', version: 7,
      labels: { de: 'Autre modification allemande', fr: 'Version française serveur', it: 'Versione italiana server' } };
    page.reloadVersion(); http.expectOne(path + '/' + row.id).flush(server);
    expect(page.form.getRawValue()).toEqual({ code: server.code, languageTag: server.languageTag, ...server.labels });
    expect(page.form.controls.code.disabled).toBe(true);
    expect(page.conflict()).toBe(false);
    expect(page.notice()).toContain('Réappliquez');
    http.expectNone(request => request.method === 'PUT');
    page.form.controls.fr.setValue('Brouillon réappliqué');
    page.save(); const request = http.expectOne(path + '/' + row.id);
    expect(request.request.body).toEqual({ version: 7, languageTag: 'de',
      labels: { ...server.labels, fr: 'Brouillon réappliqué' } });
    request.flush({ ...server, version: 8 }); http.expectOne(path).flush([row]);
  });
  it('keeps the dialog when reload fails and preserves the draft', () => {
    const { page } = component(); page.open(row, 'edit'); page.form.controls.fr.setValue('Brouillon');
    page.save(); http.expectOne(path + '/' + row.id).flush({}, { status: 409, statusText: 'Conflict' });
    page.reloadVersion(); http.expectOne(path + '/' + row.id).flush({}, { status: 404, statusText: 'Not Found' });
    expect(page.conflict()).toBe(true); expect(page.error()).toContain('n’existe plus');
    expect(page.form.controls.fr.value).toBe('Brouillon');
  });
  it('retries network errors without exposing credentials or losing list state', () => {
    const { page } = component(); page.load();
    http.expectOne(path).error(new ProgressEvent('error')); expect(page.loadError()).toContain('Service inaccessible');
    page.load(); http.expectOne(path).flush([row]); expect(page.languages()).toEqual([row]);
    page.open(row, 'edit'); page.cancel(); http.expectNone(request => request.method !== 'GET');
  });
  it('updates visible modal errors in all interface languages without clearing the draft', () => {
    const { page } = component(); page.create(); fill(page); page.form.controls.code.setValue('bad'); page.save();
    const i18n = TestBed.inject(I18nService);
    i18n.setLanguage('de'); expect(page.error()).toContain('Prüfen');
    i18n.setLanguage('it'); expect(page.error()).toContain('Verifica');
    expect(page.form.controls.fr.value).toBe('Nouvelle langue');
  });
});
