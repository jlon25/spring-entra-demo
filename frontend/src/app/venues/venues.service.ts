import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
export interface HearingVenue { readonly id: string; readonly label: string; readonly version: number; }
export interface HearingVenueInput { readonly label: string; }
@Injectable({ providedIn: 'root' })
export class VenuesService {
  private readonly http = inject(HttpClient);
  private readonly path = '/api/hearing-venues';
  list() { return this.http.get<HearingVenue[]>(this.path); }
  get(id: string) { return this.http.get<HearingVenue>(this.path + '/' + encodeURIComponent(id)); }
  create(input: HearingVenueInput) { return this.http.post<HearingVenue>(this.path, { label: input.label.trim() }); }
  remove(id: string, version: number) {
    return this.http.delete<void>(this.path + '/' + encodeURIComponent(id), { params: { version } });
  }
  update(id: string, input: HearingVenueInput, version: number) {
    return this.http.put<HearingVenue>(this.path + '/' + encodeURIComponent(id), { label: input.label.trim(), version });
  }
}
