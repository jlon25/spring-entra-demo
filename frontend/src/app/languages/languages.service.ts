import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';

export interface LanguageLabels { readonly de: string; readonly fr: string; readonly it: string; }
export interface CatalogueLanguage {
  readonly id: string; readonly code: string; readonly languageTag: string | null;
  readonly labels: LanguageLabels; readonly version: number;
}
export interface LanguageInput { readonly labels: LanguageLabels; readonly languageTag: string | null; }

@Injectable({ providedIn: 'root' })
export class LanguagesService {
  private readonly http = inject(HttpClient);
  private readonly path = '/api/languages';
  list() { return this.http.get<CatalogueLanguage[]>(this.path); }
  get(id: string) { return this.http.get<CatalogueLanguage>(this.path + '/' + encodeURIComponent(id)); }
  create(code: string, input: LanguageInput) {
    return this.http.post<CatalogueLanguage>(this.path, { code, ...this.input(input) });
  }
  update(id: string, input: LanguageInput, version: number) {
    return this.http.put<CatalogueLanguage>(this.path + '/' + encodeURIComponent(id), { ...this.input(input), version });
  }
  private input(input: LanguageInput): LanguageInput {
    return { languageTag: input.languageTag?.trim() || null,
      labels: { de: input.labels.de.trim(), fr: input.labels.fr.trim(), it: input.labels.it.trim() } };
  }
}
