import { ListIconComponent } from '../shared/list-icon.component';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, Injector, OnInit, signal, ViewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, forkJoin } from 'rxjs';
import { AuthService } from '../auth.service';
import { I18nService, type LocalizedMessage } from '../i18n/i18n.service';
import { CatalogueLanguage, CatalogueKind, LanguagesService } from './languages.service';

type Editor = { mode: 'create' | 'edit' | 'view' | 'association' | 'status'; id: string | null; version: number | null };
const requiredLabel = (control: { value: unknown }) => typeof control.value === 'string'
  && control.value.trim().length > 0 && control.value.trim().length <= 160 ? null : { label: true };

@Component({
  selector: 'app-languages', imports: [ReactiveFormsModule, ListIconComponent],
  templateUrl: './languages.component.html', styleUrl: './languages.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LanguagesComponent implements OnInit {
  readonly auth = inject(AuthService);
  readonly i18n = inject(I18nService);
  private readonly api = inject(LanguagesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  @ViewChild('editorDialog') private dialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('codeInput') private codeInput?: ElementRef<HTMLInputElement>;
  @ViewChild('deInput') private deInput?: ElementRef<HTMLInputElement>;
  @ViewChild('closeButton') private closeButton?: ElementRef<HTMLButtonElement>;
  @ViewChild('errorSummary') private summary?: ElementRef<HTMLElement>;
  @ViewChild('listTitle') private title?: ElementRef<HTMLElement>;
  private trigger: HTMLElement | null = null;
  private requestId = 0;
  readonly tabs: CatalogueKind[] = ['variants', 'bases', 'regions'];
  readonly kind = signal<CatalogueKind>('variants');
  readonly filter = signal('active');
  readonly bases = signal<CatalogueLanguage[]>([]);
  readonly regions = signal<CatalogueLanguage[]>([]);
  readonly optionsLoading = signal(false);
  readonly selected = signal<CatalogueLanguage | null>(null);
  readonly associationForm = new FormGroup({
    languageId: new FormControl('', { nonNullable: true }),
    regionId: new FormControl('', { nonNullable: true })
  });
  readonly activeChoice = new FormControl(true, { nonNullable: true });
  readonly visible = computed(() => this.languages().filter(item => this.kind() === 'regions' || this.filter() === 'all'
    || this.isActive(item) === (this.filter() === 'active')));
  isActive(item: CatalogueLanguage): boolean { return item.effectiveActive ?? item.active ?? true; }
  labelFor(id: string | null | undefined, rows: CatalogueLanguage[]): string {
    return rows.find(item => item.id === id)?.labels[this.i18n.lang()] ?? this.i18n.t('language.unassigned');
  }
  associationPreview(): string {
    const { languageId, regionId } = this.associationForm.getRawValue();
    const base = this.bases().find(item => item.id === languageId);
    const region = this.regions().find(item => item.id === regionId);
    if (!base) return this.i18n.t('language.chooseBase');
    return base.labels[this.i18n.lang()] + (region ? ' (' + region.labels[this.i18n.lang()] + ')' : '');
  }
  readonly focusedTab = signal<CatalogueKind>('variants');
  tabKeydown(event: KeyboardEvent, tab: CatalogueKind): void {
    if (this.editor() || this.loading()) return;
    const index = this.tabs.indexOf(tab);
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': next = (index + this.tabs.length - 1) % this.tabs.length; break;
      case 'ArrowRight': next = (index + 1) % this.tabs.length; break;
      case 'Home': next = 0; break;
      case 'End': next = this.tabs.length - 1; break;
      default: return;
    }
    event.preventDefault();
    this.focusedTab.set(this.tabs[next]);
    const button = event.currentTarget;
    if (button instanceof HTMLElement) {
      button.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
    }
  }
  changeKind(kind: CatalogueKind): void {
    if (this.editor() || this.loading()) return;
    this.focusedTab.set(kind); this.kind.set(kind); if (kind === 'variants') this.loadOptions(); this.filter.set('active'); this.clearFeedback(); this.load();
  }
  private loadOptions(): void {
    this.optionsLoading.set(true);
    forkJoin({ bases: this.api.list('bases'), regions: this.api.list('regions') })
      .pipe(finalize(() => this.optionsLoading.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
        next: data => { this.bases.set(data.bases); this.regions.set(data.regions); },
        error: (failure: unknown) => { if (this.editor()) this.errorMessage.set(this.failure(failure)); else this.loadMessage.set(this.failure(failure)); }
      });
  }
  settings(item: CatalogueLanguage, mode: 'association' | 'status', event?: Event): void {
    if (!this.canOpen(true)) return;
    this.capture(event); this.clearFeedback(); this.selected.set(item);
    this.editor.set({ mode, id: item.id, version: item.version });
    this.associationForm.reset({ languageId: item.languageId ?? '', regionId: item.regionId ?? '' });
    this.activeChoice.setValue(!(item.active ?? true));
    if (mode === 'association') this.loadOptions();
    this.focusEditor();
  }
  readonly languages = signal<CatalogueLanguage[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly reloading = signal(false);
  readonly conflict = signal(false);
  readonly editor = signal<Editor | null>(null);
  private readonly loadMessage = signal<LocalizedMessage | null>(null);
  private readonly errorMessage = signal<LocalizedMessage | null>(null);
  private readonly noticeMessage = signal<LocalizedMessage | null>(null);
  readonly loadError = computed(() => this.i18n.message(this.loadMessage()));
  readonly error = computed(() => this.i18n.message(this.errorMessage()));
  readonly notice = computed(() => this.i18n.message(this.noticeMessage()));
  readonly form = new FormGroup({
    code: new FormControl('', { nonNullable: true, validators: [control =>
      typeof control.value === 'string' && new RegExp(this.kind() === 'variants' ? '^[A-Z][A-Z0-9_-]{0,31}$' : '^[A-Z][A-Z0-9_-]{0,63}$').test(control.value) ? null : { code: true }] }),
    languageTag: new FormControl('', { nonNullable: true, validators: [control =>
      typeof control.value === 'string' && (!control.value.trim() || /^[a-z]{2,3}$/.test(control.value.trim()))
        ? null : { tag: true }] }),
    de: new FormControl('', { nonNullable: true, validators: [requiredLabel] }),
    fr: new FormControl('', { nonNullable: true, validators: [requiredLabel] }),
    it: new FormControl('', { nonNullable: true, validators: [requiredLabel] })
  });
  ngOnInit(): void { this.load(); }
  load(): void {
    if (!this.auth.hasScope('languages.read')) {
      this.languages.set([]);
      this.loadMessage.set({ key: 'language.forbidden' });
      return;
    }
    if (this.kind() === 'variants' && !this.bases().length && !this.optionsLoading()) this.loadOptions();
    const requestId = ++this.requestId;
    this.loading.set(true);
    this.languages.set([]);
    this.loadMessage.set(null);
    this.api.list(this.kind()).pipe(finalize(() => { if (requestId === this.requestId) this.loading.set(false); }),
      takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rows => {
        if (requestId === this.requestId) {
          this.languages.set(rows);
          if (this.kind() === 'bases') this.bases.set(rows);
          if (this.kind() === 'regions') this.regions.set(rows);
        }
      },
      error: (failure: unknown) => { if (requestId === this.requestId) this.loadMessage.set(this.failure(failure)); }
    });
  }
  create(event?: Event): void {
    if (!this.canOpen(true) || this.loading()) return;
    this.capture(event);
    this.clearFeedback();
    this.editor.set({ mode: 'create', id: null, version: null });
    this.form.enable();
    this.form.reset({ code: '', languageTag: '', de: '', fr: '', it: '' });
    this.associationForm.reset({ languageId: '', regionId: '' });
    if (this.kind() === 'variants' && !this.bases().length && !this.optionsLoading()) this.loadOptions();
    this.focusEditor();
  }
  open(item: CatalogueLanguage, mode: 'edit' | 'view', event?: Event): void {
    if (this.kind() === 'variants' && mode === 'edit') { this.settings(item, 'association', event); return; }
    if (!this.canOpen(mode === 'edit')) return;
    this.capture(event);
    this.clearFeedback();
    this.selected.set(item);
    this.editor.set({ mode, id: item.id, version: item.version });
    this.form.enable();
    this.form.reset({ code: item.code, languageTag: item.languageTag ?? '', ...item.labels });
    if (mode === 'view') this.form.disable();
    else this.form.controls.code.disable();
    this.focusEditor();
  }
  private canOpen(write: boolean): boolean {
    return this.auth.hasScope('languages.read') && (!write || this.auth.hasScope('languages.write'))
      && !this.editor() && !this.saving() && !this.reloading() && !this.optionsLoading();
  }
  cancel(): void {
    if (this.saving() || this.reloading()) return;
    this.closeEditor();
    this.clearFeedback();
  }
  cancelDialog(event: Event): void { event.preventDefault(); this.cancel(); }
  save(): void {
    const editor = this.editor();
    if (!editor || editor.mode === 'view' || !this.auth.hasScope('languages.write')
        || this.saving() || this.reloading() || this.conflict() || this.optionsLoading()) return;
    this.errorMessage.set(null);
    if (((editor.mode === 'association' || (editor.mode === 'create' && this.kind() === 'variants')) && !this.associationForm.controls.languageId.value)
        || (this.kind() !== 'variants' && editor.mode !== 'status' && this.form.invalid)) {
      this.form.markAllAsTouched();
      this.errorMessage.set({ key: 'language.invalid' });
      this.focusError();
      return;
    }
    const raw = this.form.getRawValue();
    const input = { languageTag: raw.languageTag.trim() || null,
      labels: { de: raw.de, fr: raw.fr, it: raw.it } };
    this.saving.set(true);
    const links = this.associationForm.getRawValue();
    const operation = editor.mode === 'association'
      ? this.api.associate(editor.id!, links.languageId, links.regionId || null, editor.version!)
      : editor.mode === 'status' ? this.api.status(editor.id!, this.activeChoice.value, editor.version!, this.kind())
      : editor.mode === 'create' ? (this.kind() === 'variants' ? this.api.create(links.languageId, links.regionId || null)
        : this.api.createReference(raw.code, input, this.kind()))
      : this.api.updateReference(editor.id!, input, editor.version!, this.kind());
    operation.pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        if (this.kind() === 'variants' && saved.languageId && !this.bases().some(base => base.id === saved.languageId)) this.loadOptions();
        this.closeEditor();
        this.noticeMessage.set({ key: 'language.saved', params: { code: saved.code } });
        this.load();
      },
      error: (failure: unknown) => {
        if (failure instanceof HttpErrorResponse && failure.status === 409) {
          if (editor.mode === 'create') this.errorMessage.set({ key: this.kind() === 'variants' ? 'language.failed' : 'language.duplicate' });
          else { this.conflict.set(true); this.errorMessage.set({ key: 'language.conflict' }); }
        } else this.errorMessage.set(this.failure(failure));
        this.focusError();
      }
    });
  }
  reloadVersion(): void {
    const editor = this.editor();
    if (!editor || !['edit', 'association', 'status'].includes(editor.mode) || !editor.id || !this.conflict() || this.saving()
        || this.reloading() || !this.auth.hasScope('languages.read')) return;
    this.reloading.set(true);
    (this.kind() === 'variants' ? this.api.get(editor.id) : this.api.reference(editor.id, this.kind())).pipe(finalize(() => this.reloading.set(false)),
      takeUntilDestroyed(this.destroyRef)).subscribe({
      next: current => {
        this.editor.set({ ...editor, version: current.version });
        // Explicit reload discards the stale form so unchanged translations cannot
        // silently overwrite another editor's newer values on the next save.
        this.selected.set(current);
        this.associationForm.reset({ languageId: current.languageId ?? '', regionId: current.regionId ?? '' });
        this.activeChoice.setValue(current.active ?? true);
        this.form.reset({ code: current.code, languageTag: current.languageTag ?? '', ...current.labels });
        this.form.controls.code.disable();
        this.conflict.set(false);
        this.errorMessage.set(null);
        this.noticeMessage.set({ key: 'language.reloaded' });
        this.focusEditor();
      },
      error: (failure: unknown) => { this.errorMessage.set(this.failure(failure)); this.focusError(); }
    });
  }
  private failure(failure: unknown): LocalizedMessage {
    if (failure instanceof HttpErrorResponse) {
      switch (failure.status) {
        case 0: return { key: 'language.network' };
        case 400: return { key: 'language.badRequest' };
        case 401: return { key: 'language.unauthorized' };
        case 403: return { key: 'language.forbidden' };
        case 404: return { key: 'language.missing' };
      }
    }
    return { key: 'language.failed' };
  }
  private clearFeedback(): void {
    this.errorMessage.set(null); this.noticeMessage.set(null); this.conflict.set(false);
  }
  private capture(event?: Event): void {
    const focused = this.title?.nativeElement.ownerDocument.activeElement;
    this.trigger = event?.currentTarget instanceof HTMLElement ? event.currentTarget
      : focused instanceof HTMLElement ? focused : null;
  }
  private closeEditor(): void {
    this.dialog?.nativeElement.close();
    this.editor.set(null);
    const trigger = this.trigger; this.trigger = null;
    afterNextRender(() => {
      if (trigger?.isConnected && !trigger.matches(':disabled')) trigger.focus();
      else this.title?.nativeElement.focus();
    }, { injector: this.injector });
  }
  private focusEditor(): void {
    afterNextRender(() => {
      const dialog = this.dialog?.nativeElement;
      if (dialog && !dialog.open) dialog.showModal();
      if (this.editor()?.mode === 'view') this.closeButton?.nativeElement.focus();
      else if (this.editor()?.mode === 'create' && this.kind() !== 'variants') this.codeInput?.nativeElement.focus();
      else if (this.deInput) this.deInput.nativeElement.focus();
      else dialog?.querySelector<HTMLElement>('select, input, button')?.focus();
    }, { injector: this.injector });
  }
  private focusError(): void {
    afterNextRender(() => this.summary?.nativeElement.focus(), { injector: this.injector });
  }
  trapFocus(event: KeyboardEvent): void {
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
}
