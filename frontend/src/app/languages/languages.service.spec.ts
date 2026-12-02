import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CatalogueLanguage, LanguagesService } from './languages.service';

describe('Languages HTTP contract', () => {
  let api: LanguagesService;
  let http: HttpTestingController;
  const row: CatalogueLanguage = { id: 'fictitious-id', code: 'TEST', languageTag: null,
    labels: { de: 'Deutsch', fr: 'Français', it: 'Italiano' }, version: 2 };
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(LanguagesService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('lists the shared catalogue and reads an encoded identifier', () => {
    api.list().subscribe(rows => expect(rows).toEqual([row]));
    http.expectOne('/api/languages').flush([row]);
    api.get('id/part').subscribe();
    http.expectOne('/api/languages/id%2Fpart').flush(row);
  });
  it('posts only explicit fields and normalizes an empty optional tag', () => {
    const input = { ...row, labels: { ...row.labels, de: '  Deutsch  ', unexpected: 'excluded' }, languageTag: ' ' };
    api.create('TEST', input).subscribe();
    const request = http.expectOne('/api/languages');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ code: 'TEST', languageTag: null, labels: row.labels });
    request.flush(row);
  });
  it('puts translations and the captured version without sending the immutable code or extra fields', () => {
    api.update(row.id, { ...row, languageTag: ' fr ' }, 2).subscribe();
    const request = http.expectOne('/api/languages/' + row.id);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ labels: row.labels, languageTag: 'fr', version: 2 });
    request.flush({ ...row, version: 3 });
  });
});
