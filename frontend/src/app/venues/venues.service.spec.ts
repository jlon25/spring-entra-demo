import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HearingVenue, VenuesService } from './venues.service';
describe('Venues HTTP contract', () => {
  let api: VenuesService;
  let http: HttpTestingController;
  const row: HearingVenue = { id: 'fictitious-id', label: 'Lieu fictif', version: 2, active: true, statusChanges: [] };
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(VenuesService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('filters active venues by default, accepts inactive and reads an identifier', () => {
    api.list().subscribe(rows => expect(rows).toEqual([row]));
    http.expectOne('/api/hearing-venues?active=true').flush([row]);
    api.list(false).subscribe();
    http.expectOne('/api/hearing-venues?active=false').flush([]);
    api.get(row.id).subscribe(value => expect(value).toEqual(row));
    http.expectOne('/api/hearing-venues/' + row.id).flush(row);
  });
  it('posts only the normalized label', () => {
    api.create({ ...row, label: '  Lieu fictif  ' }).subscribe();
    const request = http.expectOne('/api/hearing-venues');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ label: 'Lieu fictif' });
    request.flush(row);
  });
  it('sends only the target state, calendar date and captured version', () => {
    const input = { active: false, effectiveDate: '2099-06-15', label: 'Extra' };
    api.setStatus(row.id, input, 2).subscribe();
    const request = http.expectOne('/api/hearing-venues/' + row.id + '/status');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ active: false, effectiveDate: '2099-06-15', version: 2 });
    request.flush({ ...row, version: 3 });
  });
  it('puts the captured version and excludes extra input fields', () => {
    api.update(row.id, { ...row, label: '  Nouveau  ' }, 2).subscribe();
    const request = http.expectOne('/api/hearing-venues/' + row.id);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ label: 'Nouveau', version: 2 });
    request.flush({ ...row, version: 3 });
  });
});
