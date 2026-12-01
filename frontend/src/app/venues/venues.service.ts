import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
export interface VenueStatusChange { readonly effectiveDate: string; readonly active: boolean; }
export interface HearingVenue {
  readonly id: string; readonly label: string; readonly version: number;
  readonly active: boolean; readonly statusChanges: readonly VenueStatusChange[];
}
export interface HearingVenueInput { readonly label: string; }
export interface VenueStatusInput { readonly active: boolean; readonly effectiveDate: string; }
@Injectable({ providedIn: 'root' })
export class VenuesService {
  private readonly http = inject(HttpClient);
  private readonly path = '/api/hearing-venues';
  list(active = true) { return this.http.get<HearingVenue[]>(this.path, { params: { active } }); }
  get(id: string) { return this.http.get<HearingVenue>(this.path + '/' + encodeURIComponent(id)); }
  create(input: HearingVenueInput) { return this.http.post<HearingVenue>(this.path, { label: input.label.trim() }); }
  setStatus(id: string, input: VenueStatusInput, version: number) {
    return this.http.put<HearingVenue>(this.path + '/' + encodeURIComponent(id) + '/status',
      { active: input.active, effectiveDate: input.effectiveDate, version });
  }
  update(id: string, input: HearingVenueInput, version: number) {
    return this.http.put<HearingVenue>(this.path + '/' + encodeURIComponent(id), { label: input.label.trim(), version });
  }
}
