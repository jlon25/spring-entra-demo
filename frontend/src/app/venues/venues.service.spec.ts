import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HearingVenue, VenuesService } from './venues.service';
describe('Venues HTTP contract', () => {
  let api: VenuesService;
  let http: HttpTestingController;
  const row: HearingVenue = { id: 'fictitious-id', label: 'Lieu fictif', version: 2 };
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(VenuesService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('lists venues without an invented filter and reads an identifier', () => {
    api.list().subscribe(rows => expect(rows).toEqual([row]));
    http.expectOne('/api/hearing-venues').flush([row]);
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
  it('deletes only the captured version and accepts an empty 204', () => {
    api.remove(row.id, row.version).subscribe(value => expect(value).toBeNull());
    const request = http.expectOne('/api/hearing-venues/' + row.id + '?version=2');
    expect(request.request.method).toBe('DELETE');
    expect(request.request.body).toBeNull();
    request.flush(null, { status: 204, statusText: 'No Content' });
  });
  it('puts the captured version and excludes extra input fields', () => {
    api.update(row.id, { ...row, label: '  Nouveau  ' }, 2).subscribe();
    const request = http.expectOne('/api/hearing-venues/' + row.id);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ label: 'Nouveau', version: 2 });
    request.flush({ ...row, version: 3 });
  });
});
