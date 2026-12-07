import { ListIconComponent } from '../shared/list-icon.component';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, Injector, OnInit, signal, ViewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { AuthService } from '../auth.service';
import { I18nService, type LocalizedMessage } from '../i18n/i18n.service';
import { HearingVenue, VenuesService } from './venues.service';

@Component({
  selector: 'app-venues', imports: [ReactiveFormsModule, ListIconComponent],
  templateUrl: './venues.component.html', styleUrl: './venues.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class VenuesComponent implements OnInit {
  readonly auth = inject(AuthService);
  readonly i18n = inject(I18nService);
  private readonly api = inject(VenuesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  @ViewChild('editorDialog') private dialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('editorInput') private input?: ElementRef<HTMLInputElement>;
  @ViewChild('errorSummary') private summary?: ElementRef<HTMLElement>;
  @ViewChild('listTitle') private title?: ElementRef<HTMLElement>;
  private trigger: HTMLElement | null = null;
  @ViewChild('statusDialog') private statusDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('statusCancel') private statusCancel?: ElementRef<HTMLButtonElement>;
  @ViewChild('statusSummary') private statusSummary?: ElementRef<HTMLElement>;
  private statusTrigger: HTMLElement | null = null;
  readonly statusEditor = signal<{ venue: HearingVenue; active: boolean } | null>(null);
  readonly statusSaving = signal(false);
  readonly statusReloading = signal(false);
  readonly statusBlocked = signal(false);
  private readonly changeMessage = signal<LocalizedMessage | null>(null);
  readonly statusError = computed(() => this.i18n.message(this.changeMessage()));
  readonly activeFilter = signal(true);
  readonly statusForm = new FormGroup({
    effectiveDate: new FormControl('', { nonNullable: true, validators: [control => {
      const value: unknown = control.value;
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < venueToday()) return { date: true };
      const parsed = new Date(value + 'T00:00:00Z');
      return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? null : { date: true };
    }] })
  });
  readonly viewing = signal<HearingVenue | null>(null);
  @ViewChild('viewDialog') private viewDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('viewTitle') private viewTitle?: ElementRef<HTMLHeadingElement>;
  private viewTrigger: HTMLElement | null = null;
  view(venue: HearingVenue, event?: Event): void {
    if (!this.auth.hasScope('hearing-venues.read') || this.editor() || this.statusEditor() || this.viewing() || this.loading()) return;
    this.viewTrigger = event?.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    this.viewing.set(venue);
    afterNextRender(() => { this.viewDialog?.nativeElement.showModal(); this.viewTitle?.nativeElement.focus(); }, { injector: this.injector });
  }
  closeView(event?: Event): void {
    event?.preventDefault();
    this.viewDialog?.nativeElement.close(); this.viewing.set(null);
    const trigger = this.viewTrigger; this.viewTrigger = null;
    afterNextRender(() => { if (trigger?.isConnected) trigger.focus(); else this.title?.nativeElement.focus(); }, { injector: this.injector });
  }
  chooseStatus(event: Event): void {
    const target = this.statusEditor();
    if (!target || this.statusSaving() || this.statusReloading() || !(event.target instanceof HTMLSelectElement)) return;
    this.statusEditor.set({ ...target, active: event.target.value === 'active' });
  }
  today = venueToday;
  scheduledChanges(venue: HearingVenue) { return venue.statusChanges.filter(change => change.effectiveDate >= venueToday()); }
  replacementDate(): boolean {
    const target = this.statusEditor();
    return !!target?.venue.statusChanges.some(change => change.effectiveDate === this.statusForm.controls.effectiveDate.value);
  }
  setFilter(active: boolean): void {
    if (this.viewing() || this.editor() || this.statusEditor() || this.loading() || active === this.activeFilter()) return;
    this.activeFilter.set(active);
    this.statusMessage.set(null);
    this.load();
  }
  private requestId = 0;
  readonly venues = signal<HearingVenue[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly reloading = signal(false);
  readonly conflict = signal(false);
  readonly serverLabelError = signal(false);
  readonly editor = signal<{ id: string | null; version: number | null } | null>(null);
  private readonly loadMessage = signal<LocalizedMessage | null>(null);
  readonly loadError = computed(() => this.i18n.message(this.loadMessage()));
  private readonly errorMessage = signal<LocalizedMessage | null>(null);
  readonly error = computed(() => this.i18n.message(this.errorMessage()));
  private readonly statusMessage = signal<LocalizedMessage | null>(null);
  readonly status = computed(() => this.i18n.message(this.statusMessage()));
  readonly form = new FormGroup({
    label: new FormControl('', { nonNullable: true, validators: [control => {
      const value: unknown = control.value;
      return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 120
        ? null : { label: true };
    }] })
  });
  ngOnInit(): void { this.load(); }
  load(): void {
    const requestId = ++this.requestId;
    this.loading.set(true);
    this.venues.set([]);
    this.loadMessage.set(null);
    this.api.list(this.activeFilter()).pipe(
      finalize(() => { if (requestId === this.requestId) this.loading.set(false); }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: rows => { if (requestId === this.requestId) this.venues.set(rows); },
      error: (failure: unknown) => { if (requestId === this.requestId) this.loadMessage.set(this.failure(failure)); }
    });
  }
  create(event?: Event): void {
    if (!this.canOpen() || this.loading()) return;
    this.capture(event);
    this.clearFeedback();
    this.editor.set({ id: null, version: null });
    this.form.reset({ label: '' });
    this.focusEditor();
  }
  edit(venue: HearingVenue, event?: Event): void {
    if (!this.canOpen()) return;
    this.capture(event);
    this.clearFeedback();
    this.setEditor(venue);
    this.focusEditor();
  }
  private canOpen(): boolean {
    return !this.viewing() && this.auth.hasScope('hearing-venues.write') && !this.editor() && !this.statusEditor() && !this.saving() && !this.reloading() && !this.statusSaving() && !this.statusReloading();
  }
  cancel(): void {
    if (this.saving() || this.reloading()) return;
    this.closeEditor();
    this.clearFeedback();
  }
  cancelEditorDialog(event: Event): void { event.preventDefault(); this.cancel(); }
  save(): void {
    const editor = this.editor();
    if (!editor || !this.auth.hasScope('hearing-venues.write') || this.saving() || this.reloading() || this.conflict()) return;
    this.errorMessage.set(null);
    this.serverLabelError.set(false);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage.set({ key: 'venue.invalid' });
      this.focusError();
      return;
    }
    const input = { label: this.form.getRawValue().label.trim() };
    this.saving.set(true);
    const operation = editor.id === null ? this.api.create(input) : this.api.update(editor.id, input, editor.version!);
    operation.pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.closeEditor();
        this.statusMessage.set({ key: 'venue.saved', params: { label: saved.label } });
        this.load();
      },
      error: (failure: unknown) => {
        if (failure instanceof HttpErrorResponse && failure.status === 409) {
          this.conflict.set(true);
          this.errorMessage.set({ key: 'venue.conflict' });
        } else {
          this.errorMessage.set(this.failure(failure));
          if (failure instanceof HttpErrorResponse && failure.status === 400) {
            const body: unknown = failure.error;
            this.serverLabelError.set(!!body && typeof body === 'object' && 'errors' in body
              && Array.isArray(body.errors) && body.errors.some((item: unknown) =>
                !!item && typeof item === 'object' && 'field' in item && item.field === 'label'));
          }
        }
        this.focusError();
      }
    });
  }
  reloadVersion(): void {
    const editor = this.editor();
    if (!editor?.id || this.saving() || this.reloading() || !this.auth.hasScope('hearing-venues.write')) return;
    this.reloading.set(true);
    this.errorMessage.set(null);
    this.api.get(editor.id).pipe(finalize(() => this.reloading.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: current => {
        this.setEditor(current);
        this.clearFeedback();
        this.statusMessage.set({ key: 'venue.reloaded' });
        this.focusEditor();
      },
      error: (failure: unknown) => { this.errorMessage.set(this.failure(failure)); this.focusError(); }
    });
  }
  requestStatus(venue: HearingVenue, active: boolean, event?: Event): void {
    if (!this.canOpen() || this.loading()) return;
    const focused = this.title?.nativeElement.ownerDocument.activeElement;
    this.statusTrigger = event?.currentTarget instanceof HTMLElement ? event.currentTarget
      : focused instanceof HTMLElement ? focused : null;
    this.clearFeedback();
    this.statusEditor.set({ venue: { ...venue, statusChanges: venue.statusChanges.map(change => ({ ...change })) }, active });
    this.statusForm.reset({ effectiveDate: venueToday() });
    this.statusBlocked.set(false);
    this.changeMessage.set(null);
    this.focusStatus();
  }
  cancelStatus(): void {
    if (this.statusSaving() || this.statusReloading()) return;
    this.closeStatus();
  }
  cancelStatusDialog(event: Event): void { event.preventDefault(); this.cancelStatus(); }
  confirmStatus(): void {
    const target = this.statusEditor();
    if (!target || !this.auth.hasScope('hearing-venues.write') || this.statusSaving()
        || this.statusReloading() || this.statusBlocked() || this.saving() || this.reloading()) return;
    this.statusForm.controls.effectiveDate.updateValueAndValidity();
    if (this.statusForm.invalid) {
      this.statusForm.markAllAsTouched();
      this.changeMessage.set({ key: 'venue.dateInvalid' });
      this.focusStatusError();
      return;
    }
    this.statusSaving.set(true);
    this.changeMessage.set(null);
    this.api.setStatus(target.venue.id, { active: target.active, effectiveDate: this.statusForm.controls.effectiveDate.value },
      target.venue.version).pipe(finalize(() => this.statusSaving.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.closeStatus();
        this.statusMessage.set({ key: 'venue.statusSaved', params: { label: saved.label } });
        this.load();
      },
      error: (failure: unknown) => {
        if (failure instanceof HttpErrorResponse && failure.status === 404) {
          this.closeStatus();
          this.statusMessage.set({ key: 'venue.statusMissing' });
          this.load();
        } else {
          if (failure instanceof HttpErrorResponse && failure.status === 409) {
            this.statusBlocked.set(true);
            this.changeMessage.set({ key: 'venue.statusConflict' });
          } else this.changeMessage.set(this.failure(failure));
          this.focusStatusError();
        }
      }
    });
  }
  reloadStatus(): void {
    const target = this.statusEditor();
    if (!target || !this.auth.hasScope('hearing-venues.write') || !this.statusBlocked()
        || this.statusSaving() || this.statusReloading()) return;
    this.statusReloading.set(true);
    this.changeMessage.set(null);
    this.api.get(target.venue.id).pipe(finalize(() => this.statusReloading.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: current => {
        this.statusEditor.set({ venue: current, active: target.active });
        this.statusBlocked.set(false);
        this.changeMessage.set({ key: 'venue.statusReloaded' });
        // Reading a fresh version never submits a state change automatically.
        this.focusStatus();
      },
      error: (failure: unknown) => {
        if (failure instanceof HttpErrorResponse && failure.status === 404) {
          this.closeStatus();
          this.statusMessage.set({ key: 'venue.statusMissing' });
          this.load();
        } else { this.changeMessage.set(this.failure(failure)); this.focusStatusError(); }
      }
    });
  }
  private closeStatus(): void {
    this.statusDialog?.nativeElement.close();
    this.statusEditor.set(null);
    this.statusBlocked.set(false);
    this.changeMessage.set(null);
    const trigger = this.statusTrigger;
    this.statusTrigger = null;
    afterNextRender(() => {
      if (trigger?.isConnected && !trigger.matches(':disabled')) trigger.focus();
      else this.title?.nativeElement.focus();
    }, { injector: this.injector });
  }
  private focusStatus(): void {
    afterNextRender(() => {
      const dialog = this.statusDialog?.nativeElement;
      if (dialog && !dialog.open) dialog.showModal();
      this.statusCancel?.nativeElement.focus();
    }, { injector: this.injector });
  }
  private focusStatusError(): void {
    afterNextRender(() => this.statusSummary?.nativeElement.focus(), { injector: this.injector });
  }
  private setEditor(venue: HearingVenue): void {
    this.editor.set({ id: venue.id, version: venue.version });
    this.form.reset({ label: venue.label });
  }
  private clearFeedback(): void {
    this.errorMessage.set(null); this.statusMessage.set(null);
    this.conflict.set(false); this.serverLabelError.set(false);
  }
  private failure(failure: unknown): LocalizedMessage {
    if (failure instanceof HttpErrorResponse) {
      switch (failure.status) {
        case 0: return { key: 'venue.network' };
        case 400: return { key: 'venue.badRequest' };
        case 401: return { key: 'venue.unauthorized' };
        case 403: return { key: 'venue.forbidden' };
        case 404: return { key: 'venue.missing' };
      }
    }
    return { key: 'venue.failure' };
  }
  trapDialogFocus(event: KeyboardEvent): void {
    if (event.key !== 'Tab' || !(event.currentTarget instanceof HTMLDialogElement)) return;
    const dialog = event.currentTarget;
    const controls = Array.from(dialog.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex]'))
      .filter(control => {
        const style = getComputedStyle(control);
        return control.tabIndex >= 0 && !control.matches(':disabled') && control.closest('[hidden], [inert]') === null
          && style.display !== 'none' && style.visibility !== 'hidden';
      });
    const first = controls[0], last = controls[controls.length - 1];
    const active = dialog.ownerDocument.activeElement;
    if (!first || !last) { event.preventDefault(); dialog.focus(); }
    else if (!controls.some(control => control === active)) { event.preventDefault(); (event.shiftKey ? last : first).focus(); }
    else if (event.shiftKey && active === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && active === last) { event.preventDefault(); first.focus(); }
  }
  private capture(event?: Event): void {
    const active = this.title?.nativeElement.ownerDocument.activeElement;
    this.trigger = event?.currentTarget instanceof HTMLElement ? event.currentTarget : active instanceof HTMLElement ? active : null;
  }
  private closeEditor(): void {
    this.dialog?.nativeElement.close();
    this.editor.set(null);
    const trigger = this.trigger;
    this.trigger = null;
    afterNextRender(() => {
      if (trigger?.isConnected && !trigger.matches(':disabled')) trigger.focus();
      else this.title?.nativeElement.focus();
    }, { injector: this.injector });
  }
  private focusEditor(): void {
    afterNextRender(() => {
      const dialog = this.dialog?.nativeElement;
      if (dialog && !dialog.open) dialog.showModal();
      this.input?.nativeElement.focus();
    }, { injector: this.injector });
  }
  private focusError(): void {
    afterNextRender(() => this.summary?.nativeElement.focus(), { injector: this.injector });
  }
}

/** Calendar date in the application's business zone, independent of the browser's zone. */
export function venueToday(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const value = (type: string) => parts.find(part => part.type === type)!.value;
  return value('year') + '-' + value('month') + '-' + value('day');
}
