import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../auth.service';
import { I18nService, LANGUAGE_STORAGE } from '../i18n/i18n.service';
import { VenuesComponent } from './venues.component';
import { HearingVenue } from './venues.service';

const path = '/api/hearing-venues';
const row: HearingVenue = { id: 'fictitious-venue', label: 'Lieu fictif', version: 2 };
describe('Venues with simulated HTTP responses', () => {
  let http: HttpTestingController;
  const permissions = { hasScope: vi.fn(() => true) };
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
    http.expectOne(path).flush([]);
    return fixture.componentInstance;
  }
  it('shows loading, empty state, then a list with accessible edit action', async () => {
    const fixture = TestBed.createComponent(VenuesComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.loading()).toBe(true);
    http.expectOne(path).flush([]);
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Aucun lieu d’audition.');
    fixture.componentInstance.load();
    http.expectOne(path).flush([row]);
    await fixture.whenStable();
    const button = fixture.nativeElement.querySelector('[aria-label="Modifier Lieu fictif"]') as HTMLButtonElement;
    expect(button.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(button.querySelector('.action-label')?.textContent).toContain('Modifier');
  });
  it('distinguishes forbidden read and network failure and retries successfully', () => {
    const page = component();
    page.load();
    http.expectOne(path).flush({}, { status: 403, statusText: 'Forbidden' });
    expect(page.loadError()).toContain('Vos droits');
    page.load();
    http.expectOne(path).error(new ProgressEvent('error'));
    expect(page.loadError()).toContain('Service inaccessible');
    page.load();
    http.expectOne(path).flush([row]);
    expect(page.loadError()).toBe('');
    expect(page.venues()).toEqual([row]);
  });
  it('hides write controls and guards mutations for read-only users', async () => {
    permissions.hasScope.mockReturnValue(false);
    const fixture = TestBed.createComponent(VenuesComponent);
    fixture.detectChanges();
    http.expectOne(path).flush([row]);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
    fixture.componentInstance.create();
    fixture.componentInstance.edit(row);
    fixture.componentInstance.requestDeletion(row);
    fixture.componentInstance.confirmDeletion();
    expect(fixture.componentInstance.editor()).toBeNull();
    http.expectNone(request => request.method !== 'GET');
  });
  it('requires explicit confirmation, cancels without a request and preserves the snapshot version', () => {
    const page = component();
    const mutable = { ...row };
    page.requestDeletion(mutable);
    mutable.version = 99;
    expect(page.deletion()?.version).toBe(2);
    page.cancelDeletion();
    http.expectNone(request => request.method === 'DELETE');
    page.requestDeletion(row);
    page.confirmDeletion();
    page.confirmDeletion();
    const event = new Event('cancel', { cancelable: true });
    page.cancelDeleteDialog(event);
    expect(event.defaultPrevented).toBe(true);
    expect(page.deletion()).not.toBeNull();
    const request = http.expectOne(path + '/' + row.id + '?version=2');
    expect(request.request.method).toBe('DELETE');
    request.flush(null, { status: 204, statusText: 'No Content' });
    expect(page.deletion()).toBeNull();
    expect(page.status()).toContain('supprimé');
    http.expectOne(path).flush([]);
  });
  it('blocks stale deletion until an explicit reload and a fresh confirmation', () => {
    const page = component();
    page.requestDeletion(row);
    page.confirmDeletion();
    http.expectOne(path + '/' + row.id + '?version=2').flush({}, { status: 409, statusText: 'Conflict' });
    expect(page.deletion()).toEqual(row);
    expect(page.deleteError()).toContain('utilisé');
    page.confirmDeletion();
    http.expectNone(request => request.method === 'DELETE');
    page.reloadDeletion();
    page.cancelDeletion();
    expect(page.deletion()).not.toBeNull();
    http.expectOne(path + '/' + row.id).flush({ ...row, label: 'Actuel', version: 3 });
    expect(page.deleteBlocked()).toBe(false);
    expect(page.deletion()?.label).toBe('Actuel');
    http.expectNone(request => request.method === 'DELETE');
    page.confirmDeletion();
    http.expectOne(path + '/' + row.id + '?version=3').flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne(path).flush([]);
  });
  it('refreshes the list when the venue is already gone rather than reporting deletion success', () => {
    const page = component();
    page.requestDeletion(row);
    page.confirmDeletion();
    http.expectOne(path + '/' + row.id + '?version=2').flush({}, { status: 404, statusText: 'Not Found' });
    expect(page.deletion()).toBeNull();
    expect(page.status()).toContain('n’existe plus');
    http.expectOne(path).flush([]);
  });
  it('retains the blocked confirmation after reload failure and localizes refusal messages', () => {
    const page = component();
    page.requestDeletion(row);
    page.confirmDeletion();
    http.expectOne(path + '/' + row.id + '?version=2').flush({}, { status: 409, statusText: 'Conflict' });
    page.reloadDeletion();
    http.expectOne(path + '/' + row.id).error(new ProgressEvent('error'));
    expect(page.deleteBlocked()).toBe(true);
    expect(page.deleteError()).toContain('Service inaccessible');
    page.cancelDeletion();
    page.requestDeletion(row);
    page.confirmDeletion();
    http.expectOne(path + '/' + row.id + '?version=2').flush({}, { status: 403, statusText: 'Forbidden' });
    expect(page.deletion()).not.toBeNull();
    TestBed.inject(I18nService).setLanguage('de');
    expect(page.deleteError()).toContain('Berechtigungen');
    TestBed.inject(I18nService).setLanguage('it');
    expect(page.deleteError()).toContain('autorizzazioni');
  });
  it('renders a named destructive confirmation and decorative icon', async () => {
    const fixture = TestBed.createComponent(VenuesComponent);
    fixture.detectChanges();
    http.expectOne(path).flush([row]);
    await fixture.whenStable();
    const button = fixture.nativeElement.querySelector('[aria-label="Supprimer Lieu fictif"]') as HTMLButtonElement;
    expect(button.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    button.click();
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    expect(dialog.textContent).toContain('irréversible');
    expect(dialog.textContent).toContain(row.label);
    expect(dialog.getAttribute('aria-describedby')).toBe('venue-delete-warning');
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
    http.expectOne(path).flush([row]);
  });
  it('updates with the version captured on opening the editor', () => {
    const page = component();
    page.edit(row);
    page.form.setValue({ label: 'Nouveau' });
    page.save();
    const request = http.expectOne(path + '/' + row.id);
    expect(request.request.body).toEqual({ label: 'Nouveau', version: 2 });
    request.flush({ ...row, label: 'Nouveau', version: 3 });
    http.expectOne(path).flush([]);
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
    http.expectOne(path).flush([]);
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
