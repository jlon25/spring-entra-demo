import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';

export interface LanguageLabels { readonly de: string; readonly fr: string; readonly it: string; }
export interface CatalogueLanguage {
  readonly id: string; readonly code: string; readonly languageTag?: string | null;
  readonly labels: LanguageLabels; readonly version: number;
  readonly languageId?: string; readonly regionId?: string | null; readonly active?: boolean; readonly effectiveActive?: boolean;
}
export type CatalogueKind = 'variants' | 'bases' | 'regions';
export interface LanguageInput { readonly labels: LanguageLabels; readonly languageTag: string | null; }

@Injectable({ providedIn: 'root' })
export class LanguagesService {
  private readonly http = inject(HttpClient);
  private readonly path = '/api/languages';
  private route(kind: CatalogueKind) {
    return kind === 'bases' ? '/api/language-bases' : kind === 'regions' ? '/api/geographic-regions' : this.path;
  }
  list(kind: CatalogueKind = 'variants') { return this.http.get<CatalogueLanguage[]>(this.route(kind)); }
  reference(id: string, kind: CatalogueKind) {
    return this.http.get<CatalogueLanguage>(this.route(kind) + '/' + encodeURIComponent(id));
  }
  createReference(code: string, input: LanguageInput, kind: CatalogueKind) {
    return this.http.post<CatalogueLanguage>(this.route(kind), { code, labels: this.input(input).labels });
  }
  updateReference(id: string, input: LanguageInput, version: number, kind: CatalogueKind) {
    return this.http.put<CatalogueLanguage>(this.route(kind) + '/' + encodeURIComponent(id), { labels: this.input(input).labels, version });
  }
  status(id: string, active: boolean, version: number, kind: CatalogueKind) {
    return this.http.put<CatalogueLanguage>(this.route(kind) + '/' + encodeURIComponent(id) + '/status', { active, version });
  }
  associate(id: string, languageId: string, regionId: string | null, version: number) {
    return this.http.put<CatalogueLanguage>(this.path + '/' + encodeURIComponent(id) + '/association', { languageId, regionId, version });
  }
  get(id: string) { return this.http.get<CatalogueLanguage>(this.path + '/' + encodeURIComponent(id)); }
  create(code: string, input: LanguageInput, languageId?: string, regionId?: string | null) {
    return this.http.post<CatalogueLanguage>(this.path, { code, ...this.input(input), ...(languageId ? { languageId } : {}), ...(regionId ? { regionId } : {}) });
  }
  update(id: string, input: LanguageInput, version: number) {
    return this.http.put<CatalogueLanguage>(this.path + '/' + encodeURIComponent(id), { ...this.input(input), version });
  }
  private input(input: LanguageInput): LanguageInput {
    return { languageTag: input.languageTag?.trim() || null,
      labels: { de: input.labels.de.trim(), fr: input.labels.fr.trim(), it: input.labels.it.trim() } };
  }
}
