import { ChangeDetectionStrategy, Component, effect, inject, ElementRef, HostListener, signal, ViewChild } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './auth.service';
import { I18nService } from './i18n/i18n.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="skip-link" href="#main-content">{{ i18n.t('app.skip') }}</a>
    <header>
      <div class="header-inner">
        <span class="brand">{{ i18n.t('app.title') }}</span>
        <nav [attr.aria-label]="i18n.t('app.navigation')">
          @if (auth.authenticated()) {
            <a routerLink="/accueil" routerLinkActive="active" ariaCurrentWhenActive="page">{{ i18n.t('app.home') }}</a>
            @if (hasAdministration()) {
              <div #administration class="administration" (keydown.escape)="closeAdministration(true, $event)">
                <button #administrationButton type="button" class="administration-toggle"
                  [attr.aria-expanded]="administrationOpen()" aria-controls="administration-links"
                  (click)="toggleAdministration()">
                  {{ i18n.t('app.administration') }}
                  <span aria-hidden="true">{{ administrationOpen() ? '▴' : '▾' }}</span>
                </button>
                <ul id="administration-links" class="administration-links" [hidden]="!administrationOpen()">
                  @if (auth.hasScope('hearing-types.read')) {
                    <li><a routerLink="/types-audition" routerLinkActive="active" ariaCurrentWhenActive="page" (click)="closeAdministration()">{{ i18n.t('app.types') }}</a></li>
                  }
                  @if (auth.hasScope('hearing-venues.read')) {
                    <li><a routerLink="/lieux-audition" routerLinkActive="active" ariaCurrentWhenActive="page" (click)="closeAdministration()">{{ i18n.t('app.venues') }}</a></li>
                  }
                </ul>
              </div>
            }
          } @else {
            <a routerLink="/login" routerLinkActive="active" ariaCurrentWhenActive="page">{{ i18n.t('app.login') }}</a>
          }
        </nav>
        <div class="header-actions">
          <div class="language-picker">
            <select id="language" [attr.aria-label]="i18n.t('app.language')" [value]="i18n.lang()" (change)="changeLanguage($event)">
              <option value="fr" lang="fr">Français</option>
              <option value="de" lang="de">Deutsch</option>
              <option value="it" lang="it">Italiano</option>
            </select>
          </div>
          @if (auth.authenticated()) {
            <button type="button" (click)="logout()">{{ i18n.t('app.logout') }}</button>
          }
        </div>
      </div>
    </header>
    <main id="main-content" tabindex="-1"><router-outlet /></main>
    <footer>{{ i18n.t('app.footer') }}</footer>
  `
})
export class AppComponent {
  readonly auth = inject(AuthService);
  readonly i18n = inject(I18nService);
  private readonly router = inject(Router);

  readonly administrationOpen = signal(false);
  @ViewChild('administration') private administration?: ElementRef<HTMLElement>;
  @ViewChild('administrationButton') private administrationButton?: ElementRef<HTMLButtonElement>;

  hasAdministration(): boolean {
    return this.auth.authenticated()
      && (this.auth.hasScope('hearing-types.read') || this.auth.hasScope('hearing-venues.read'));
  }

  toggleAdministration(): void {
    if (this.hasAdministration()) this.administrationOpen.update(open => !open);
  }

  closeAdministration(restoreFocus = false, event?: Event): void {
    if (!this.administrationOpen()) return;
    event?.preventDefault();
    event?.stopPropagation();
    this.administrationOpen.set(false);
    if (restoreFocus) this.administrationButton?.nativeElement.focus();
  }

  @HostListener('document:click', ['$event'])
  closeOutside(event: MouseEvent): void {
    if (event.target instanceof Node && !this.administration?.nativeElement.contains(event.target)) {
      this.closeAdministration();
    }
  }

  @HostListener('document:focusin', ['$event'])
  closeOnFocusOutside(event: FocusEvent): void {
    if (event.target instanceof Node && !this.administration?.nativeElement.contains(event.target)) {
      this.closeAdministration();
    }
  }

  constructor() {
    effect(() => {
      if (!this.hasAdministration()) this.administrationOpen.set(false);
      if (this.auth.expired()) void this.router.navigate(['/login']);
    });
  }

  changeLanguage(event: Event): void {
    if (event.target instanceof HTMLSelectElement) this.i18n.setLanguage(event.target.value);
  }

  logout(): void {
    this.closeAdministration();
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
