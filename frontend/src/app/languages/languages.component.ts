import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, Injector, OnInit, signal, ViewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { AuthService } from '../auth.service';
import { I18nService, type LocalizedMessage } from '../i18n/i18n.service';
import { CatalogueLanguage, LanguagesService } from './languages.service';

type Editor = { mode: 'create' | 'edit' | 'view'; id: string | null; version: number | null };
const requiredLabel = (control: { value: unknown }) => typeof control.value === 'string'
  && control.value.trim().length > 0 && control.value.trim().length <= 160 ? null : { label: true };

@Component({
  selector: 'app-languages', imports: [ReactiveFormsModule],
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
      typeof control.value === 'string' && /^[A-Z][A-Z0-9_-]{0,31}$/.test(control.value) ? null : { code: true }] }),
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
    const requestId = ++this.requestId;
    this.loading.set(true);
    this.languages.set([]);
    this.loadMessage.set(null);
    this.api.list().pipe(finalize(() => { if (requestId === this.requestId) this.loading.set(false); }),
      takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rows => { if (requestId === this.requestId) this.languages.set(rows); },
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
    this.focusEditor();
  }
  open(item: CatalogueLanguage, mode: 'edit' | 'view', event?: Event): void {
    if (!this.canOpen(mode === 'edit')) return;
    this.capture(event);
    this.clearFeedback();
    this.editor.set({ mode, id: item.id, version: item.version });
    this.form.enable();
    this.form.reset({ code: item.code, languageTag: item.languageTag ?? '', ...item.labels });
    if (mode === 'view') this.form.disable();
    else this.form.controls.code.disable();
    this.focusEditor();
  }
  private canOpen(write: boolean): boolean {
    return this.auth.hasScope('languages.read') && (!write || this.auth.hasScope('languages.write'))
      && !this.editor() && !this.saving() && !this.reloading();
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
        || this.saving() || this.reloading() || this.conflict()) return;
    this.errorMessage.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage.set({ key: 'language.invalid' });
      this.focusError();
      return;
    }
    const raw = this.form.getRawValue();
    const input = { languageTag: raw.languageTag.trim() || null,
      labels: { de: raw.de, fr: raw.fr, it: raw.it } };
    this.saving.set(true);
    const operation = editor.mode === 'create' ? this.api.create(raw.code, input)
      : this.api.update(editor.id!, input, editor.version!);
    operation.pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.closeEditor();
        this.noticeMessage.set({ key: 'language.saved', params: { code: saved.code } });
        this.load();
      },
      error: (failure: unknown) => {
        if (failure instanceof HttpErrorResponse && failure.status === 409) {
          if (editor.mode === 'create') this.errorMessage.set({ key: 'language.duplicate' });
          else { this.conflict.set(true); this.errorMessage.set({ key: 'language.conflict' }); }
        } else this.errorMessage.set(this.failure(failure));
        this.focusError();
      }
    });
  }
  reloadVersion(): void {
    const editor = this.editor();
    if (editor?.mode !== 'edit' || !editor.id || !this.conflict() || this.saving()
        || this.reloading() || !this.auth.hasScope('languages.read')) return;
    this.reloading.set(true);
    this.api.get(editor.id).pipe(finalize(() => this.reloading.set(false)),
      takeUntilDestroyed(this.destroyRef)).subscribe({
      next: current => {
        this.editor.set({ ...editor, version: current.version });
        // Explicit reload discards the stale form so unchanged translations cannot
        // silently overwrite another editor's newer values on the next save.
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
      else if (this.editor()?.mode === 'create') this.codeInput?.nativeElement.focus();
      else this.deInput?.nativeElement.focus();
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
