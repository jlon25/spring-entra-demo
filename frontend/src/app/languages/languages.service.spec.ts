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
  it('posts only the required language and optional region', () => {
    api.create('base-id', null).subscribe();
    const request = http.expectOne('/api/languages');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ languageId: 'base-id', regionId: null });
    request.flush(row);
  });
});
