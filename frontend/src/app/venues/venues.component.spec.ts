import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../auth.service';
import { I18nService, LANGUAGE_STORAGE } from '../i18n/i18n.service';
import { VenuesComponent, venueToday } from './venues.component';
import { HearingVenue } from './venues.service';

const path = '/api/hearing-venues';
const listPath = path + '?active=true';
const row: HearingVenue = { id: 'fictitious-venue', label: 'Lieu fictif', version: 2, active: true, statusChanges: [] };
describe('Venues with simulated HTTP responses', () => {
  let http: HttpTestingController;
  const permissions = { hasScope: vi.fn((_scope: string) => true) };
  beforeEach(() => {
    // State stand-ins only: real modal focus and CSS are covered in browser tests.
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true, value: vi.fn(function(this: HTMLDialogElement) { this.open = true; })
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', {
      configurable: true, value: vi.fn(function(this: HTMLDialogElement) { this.open = false; })
    });
    permissions.hasScope.mockReset().mockReturnValue(true);
    TestBed.configureTestingModule({
      imports: [VenuesComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AuthService, useValue: permissions },
        { provide: LANGUAGE_STORAGE, useValue: null }]
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { http.verify(); vi.restoreAllMocks(); });
  function component(): VenuesComponent {
    const fixture = TestBed.createComponent(VenuesComponent);
    fixture.detectChanges();
    http.expectOne(listPath).flush([]);
    return fixture.componentInstance;
  }
  it('shows loading, empty state, then a list with accessible edit action', async () => {
    const fixture = TestBed.createComponent(VenuesComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.loading()).toBe(true);
    http.expectOne(listPath).flush([]);
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Aucun lieu d’audition.');
    fixture.componentInstance.load();
    http.expectOne(listPath).flush([row]);
    await fixture.whenStable();
    const button = fixture.nativeElement.querySelector('[aria-label="Modifier Lieu fictif"]') as HTMLButtonElement;
    expect(button.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(button.querySelector('.action-label')?.textContent).toContain('Modifier');
  });
  it('distinguishes forbidden read and network failure and retries successfully', () => {
    const page = component();
    page.load();
    http.expectOne(listPath).flush({}, { status: 403, statusText: 'Forbidden' });
    expect(page.loadError()).toContain('Vos droits');
    page.load();
    http.expectOne(listPath).error(new ProgressEvent('error'));
    expect(page.loadError()).toContain('Service inaccessible');
    page.load();
    http.expectOne(listPath).flush([row]);
    expect(page.loadError()).toBe('');
    expect(page.venues()).toEqual([row]);
  });
  it('hides write controls and guards mutations for read-only users', async () => {
    permissions.hasScope.mockReturnValue(false);
    const fixture = TestBed.createComponent(VenuesComponent);
    fixture.detectChanges();
    http.expectOne(listPath).flush([row]);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.row-actions button')).toBeNull();
    fixture.componentInstance.create();
    fixture.componentInstance.edit(row);
    fixture.componentInstance.requestStatus(row, false);
    fixture.componentInstance.confirmStatus();
    expect(fixture.componentInstance.editor()).toBeNull();
    http.expectNone(request => request.method !== 'GET');
  });
  it('allows a read-only viewer to inspect details without mutation controls', async () => {
    permissions.hasScope.mockImplementation(scope => scope === 'hearing-venues.read');
    const fixture = TestBed.createComponent(VenuesComponent);
    fixture.detectChanges(); http.expectOne(listPath).flush([{ ...row, statusChanges: [
      { effectiveDate: '2099-06-15', active: false }, { effectiveDate: '2099-06-16', active: true }
    ] }]); await fixture.whenStable();
    const show = fixture.nativeElement.querySelector('[aria-label="Afficher Lieu fictif"]') as HTMLButtonElement;
    expect(show).not.toBeNull(); show.click(); await fixture.whenStable();
    const fields = Array.from(fixture.nativeElement.querySelectorAll('dialog input, dialog textarea')) as (HTMLInputElement | HTMLTextAreaElement)[];
    expect(fields.map(field => field.value)).toEqual(['Lieu fictif', 'Actif', '2099-06-15', 'Inactif', '2099-06-16', 'Actif']);
    expect(fields.every(field => field.readOnly && !field.disabled && !!field.labels?.length)).toBe(true);
    expect(fixture.nativeElement.querySelector('dialog select, dialog button[type="submit"]')).toBeNull();
    fixture.componentInstance.closeView(); await fixture.whenStable();
    fixture.componentInstance.create(); fixture.componentInstance.edit(row);
    expect(fixture.componentInstance.editor()).toBeNull();
    http.expectNone(request => request.method !== 'GET');
  });
  it('can schedule reactivation while the current venue remains active', () => {
    const page = component(); page.requestStatus(row, false);
    const choice = document.createElement('select');
    choice.innerHTML = '<option value="active">Active</option>'; choice.value = 'active';
    const event = new Event('change'); Object.defineProperty(event, 'target', { value: choice });
    page.chooseStatus(event);
    page.statusForm.setValue({ effectiveDate: '2099-06-16' }); page.confirmStatus();
    const request = http.expectOne(path + '/' + row.id + '/status');
    expect(request.request.body).toEqual({ active: true, effectiveDate: '2099-06-16', version: 2 });
    request.flush({ ...row, version: 3 }); http.expectOne(listPath).flush([row]);
  });
  it('requires confirmation, keeps the snapshot version and blocks duplicate changes while saving', () => {
    const page = component();
    const mutable = { ...row };
    page.requestStatus(mutable, false);
    mutable.version = 99;
    expect(page.statusEditor()?.venue.version).toBe(2);
    page.cancelStatus();
    http.expectNone(request => request.method === 'PUT');
    page.requestStatus(row, false);
    page.confirmStatus();
    page.confirmStatus();
    const event = new Event('cancel', { cancelable: true });
    page.cancelStatusDialog(event);
    expect(event.defaultPrevented).toBe(true);
    expect(page.statusEditor()).not.toBeNull();
    const request = http.expectOne(path + '/' + row.id + '/status');
    expect(request.request.body).toEqual({ active: false, effectiveDate: venueToday(), version: 2 });
    request.flush({ ...row, version: 3, active: false, statusChanges: [{ effectiveDate: venueToday(), active: false }] });
    expect(page.statusEditor()).toBeNull();
    http.expectOne(listPath).flush([]);
  });
  it('keeps a scheduled future change in the active view and reads the inactive filter independently', () => {
    const page = component();
    page.requestStatus(row, false);
    page.statusForm.setValue({ effectiveDate: '2099-06-15' });
    page.confirmStatus();
    http.expectOne(path + '/' + row.id + '/status').flush({
      ...row, version: 3, statusChanges: [{ effectiveDate: '2099-06-15', active: false }]
    });
    http.expectOne(listPath).flush([row]);
    expect(page.activeFilter()).toBe(true);
    expect(page.venues()).toEqual([row]);
    page.setFilter(false);
    http.expectOne(path + '?active=false').flush([{ ...row, active: false }]);
    expect(page.activeFilter()).toBe(false);
  });
  it('rejects missing, impossible and past dates before any write', () => {
    const page = component();
    page.requestStatus(row, false);
    for (const effectiveDate of ['', '2099-02-30', '2000-01-01', 'not-a-date']) {
      page.statusForm.setValue({ effectiveDate });
      page.confirmStatus();
      expect(page.statusForm.invalid).toBe(true);
      expect(page.statusError()).toContain('date valide');
    }
    http.expectNone(request => request.method === 'PUT');
  });
  it('uses the Swiss calendar day even near a UTC date boundary', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2030-12-31T23:30:00Z'));
      expect(venueToday()).toBe('2031-01-01');
    } finally { vi.useRealTimers(); }
  });
  it('blocks stale changes until reload and requires another confirmation without losing the chosen date', () => {
    const page = component();
    page.requestStatus(row, false);
    page.statusForm.setValue({ effectiveDate: '2099-06-15' });
    page.confirmStatus();
    http.expectOne(path + '/' + row.id + '/status').flush({}, { status: 409, statusText: 'Conflict' });
    expect(page.statusBlocked()).toBe(true);
    page.confirmStatus();
    http.expectNone(request => request.method === 'PUT');
    page.reloadStatus();
    page.cancelStatus();
    expect(page.statusEditor()).not.toBeNull();
    http.expectOne(path + '/' + row.id).flush({ ...row, label: 'Actuel', version: 3,
      statusChanges: [{ effectiveDate: '2099-07-01', active: true }] });
    expect(page.statusForm.controls.effectiveDate.value).toBe('2099-06-15');
    expect(page.statusBlocked()).toBe(false);
    expect(page.statusEditor()?.venue.label).toBe('Actuel');
    http.expectNone(request => request.method === 'PUT');
    page.confirmStatus();
    const request = http.expectOne(path + '/' + row.id + '/status');
    expect(request.request.body.version).toBe(3);
    request.flush({ ...row, version: 4 });
    http.expectOne(listPath).flush([]);
  });
  it('refreshes after an absent venue and keeps refusal messages translated', () => {
    const page = component();
    page.requestStatus(row, true);
    page.confirmStatus();
    http.expectOne(path + '/' + row.id + '/status').flush({}, { status: 404, statusText: 'Not Found' });
    expect(page.statusEditor()).toBeNull();
    expect(page.status()).toContain('n’existe plus');
    http.expectOne(listPath).flush([]);
    page.requestStatus(row, true);
    page.confirmStatus();
    http.expectOne(path + '/' + row.id + '/status').flush({}, { status: 403, statusText: 'Forbidden' });
    TestBed.inject(I18nService).setLanguage('de');
    expect(page.statusError()).toContain('Berechtigungen');
    TestBed.inject(I18nService).setLanguage('it');
    expect(page.statusError()).toContain('autorizzazioni');
  });
  it('keeps a blocked confirmation when its explicit reload fails', () => {
    const page = component();
    page.requestStatus(row, false);
    page.confirmStatus();
    http.expectOne(path + '/' + row.id + '/status').flush({}, { status: 409, statusText: 'Conflict' });
    page.reloadStatus();
    http.expectOne(path + '/' + row.id).error(new ProgressEvent('error'));
    expect(page.statusBlocked()).toBe(true);
    expect(page.statusError()).toContain('Service inaccessible');
  });
  it('renders reversible actions and warns before replacing a change at the same date', async () => {
    const fixture = TestBed.createComponent(VenuesComponent);
    fixture.detectChanges();
    const scheduled = { ...row, statusChanges: [{ effectiveDate: '2099-06-15', active: false }] };
    http.expectOne(listPath).flush([scheduled]);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[aria-label="Supprimer Lieu fictif"]')).toBeNull();
    const button = fixture.nativeElement.querySelector('[aria-label="Désactiver Lieu fictif"]') as HTMLButtonElement;
    expect(button.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    button.click();
    fixture.componentInstance.statusForm.setValue({ effectiveDate: '2099-06-15' });
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    expect(dialog.textContent).toContain('remplacera');
    expect(dialog.textContent).toContain('autres changements');
    expect(dialog.querySelector('time')?.getAttribute('datetime')).toBe('2099-06-15');
    expect(dialog.getAttribute('aria-describedby')).toBe('venue-status-warning');
    http.expectNone(request => request.method === 'DELETE');
  });
  it('rejects blank and overlong normalized labels without a request', () => {
    const page = component();
    page.create();
    for (const label of ['   ', 'x'.repeat(121)]) {
      page.form.setValue({ label });
      page.save();
      expect(page.form.controls.label.invalid).toBe(true);
      expect(page.form.controls.label.touched).toBe(true);
      expect(page.error()).toContain('Vérifiez');
    }
    http.expectNone(request => request.method === 'POST');
  });
  it('creates a trimmed label, prevents duplicate submission and reloads the list', () => {
    const page = component();
    page.create();
    page.form.setValue({ label: '  Lieu fictif  ' });
    page.save();
    page.save();
    const request = http.expectOne(path);
    expect(request.request.body).toEqual({ label: row.label });
    expect(request.request.method).toBe('POST');
    request.flush(row);
    expect(page.editor()).toBeNull();
    expect(page.status()).toContain(row.label);
    http.expectOne(listPath).flush([row]);
  });
  it('updates with the version captured on opening the editor', () => {
    const page = component();
    page.edit(row);
    page.form.setValue({ label: 'Nouveau' });
    page.save();
    const request = http.expectOne(path + '/' + row.id);
    expect(request.request.body).toEqual({ label: 'Nouveau', version: 2 });
    request.flush({ ...row, label: 'Nouveau', version: 3 });
    http.expectOne(listPath).flush([]);
  });
  it('preserves the draft on conflict and blocks writes until explicit reload', () => {
    const page = component();
    page.edit(row);
    page.form.setValue({ label: 'Brouillon' });
    page.save();
    http.expectOne(path + '/' + row.id).flush({}, { status: 409, statusText: 'Conflict' });
    expect(page.form.controls.label.value).toBe('Brouillon');
    expect(page.conflict()).toBe(true);
    page.save();
    http.expectNone(path + '/' + row.id);
    page.reloadVersion();
    http.expectOne(path + '/' + row.id).flush({ ...row, label: 'Serveur', version: 3 });
    expect(page.conflict()).toBe(false);
    expect(page.form.controls.label.value).toBe('Serveur');
    page.save();
    const request = http.expectOne(path + '/' + row.id);
    expect(request.request.body.version).toBe(3);
    request.flush({ ...row, version: 4 });
    http.expectOne(listPath).flush([]);
  });
  it('retains the conflict and draft if reloading fails with a missing venue', () => {
    const page = component();
    page.edit(row);
    page.form.setValue({ label: 'Brouillon' });
    page.save();
    http.expectOne(path + '/' + row.id).flush({}, { status: 409, statusText: 'Conflict' });
    page.reloadVersion();
    http.expectOne(path + '/' + row.id).flush({}, { status: 404, statusText: 'Not Found' });
    expect(page.conflict()).toBe(true);
    expect(page.form.controls.label.value).toBe('Brouillon');
    expect(page.error()).toContain('n’existe plus');
  });
  it('maps server label errors without displaying server prose and keeps the draft', () => {
    const page = component();
    page.create();
    page.form.setValue({ label: 'Brouillon' });
    page.save();
    http.expectOne(path).flush({ errors: [{ field: 'label', message: 'Untrusted server text' }] },
      { status: 400, statusText: 'Bad Request' });
    expect(page.serverLabelError()).toBe(true);
    expect(page.error()).not.toContain('Untrusted');
    expect(page.form.controls.label.value).toBe('Brouillon');
  });
  it('guards Escape while saving and changes existing error language without clearing draft', () => {
    const page = component();
    page.create();
    page.form.setValue({ label: 'Brouillon' });
    page.save();
    const event = new Event('cancel', { cancelable: true });
    page.cancelEditorDialog(event);
    expect(event.defaultPrevented).toBe(true);
    expect(page.editor()).not.toBeNull();
    http.expectOne(path).flush({}, { status: 403, statusText: 'Forbidden' });
    TestBed.inject(I18nService).setLanguage('de');
    expect(page.error()).toContain('Berechtigungen');
    expect(page.form.controls.label.value).toBe('Brouillon');
    TestBed.inject(I18nService).setLanguage('it');
    expect(page.error()).toContain('autorizzazioni');
    page.cancel();
    expect(page.editor()).toBeNull();
  });
});
