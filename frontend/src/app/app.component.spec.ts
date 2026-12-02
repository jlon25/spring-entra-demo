import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppComponent } from './app.component';
import { AuthService } from './auth.service';
import { I18nService, LANGUAGE_STORAGE } from './i18n/i18n.service';

@Component({ template: '' })
class NavigationTargetComponent {}

describe('Administration disclosure navigation with simulated authentication', () => {
  const authenticated = signal(true);
  const scopes = signal(['hearing-types.read', 'hearing-venues.read', 'languages.read']);
  const auth = {
    authenticated, expired: signal(false),
    hasScope: (scope: string) => scopes().includes(scope),
    logout: vi.fn(() => authenticated.set(false))
  };
  beforeEach(() => {
    authenticated.set(true);
    scopes.set(['hearing-types.read', 'hearing-venues.read', 'languages.read']);
    auth.expired.set(false);
    auth.logout.mockClear();
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter([
        { path: 'types-audition', component: NavigationTargetComponent },
        { path: 'lieux-audition', component: NavigationTargetComponent },
        { path: 'langues', component: NavigationTargetComponent }
      ]), { provide: AuthService, useValue: auth },
        { provide: LANGUAGE_STORAGE, useValue: null }]
    });
  });
  function setup() {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    return { fixture, root,
      toggle: root.querySelector('.administration-toggle') as HTMLButtonElement,
      links: root.querySelector('#administration-links') as HTMLUListElement };
  }
  it('starts closed and connects the native disclosure to normal links', () => {
    const { fixture, toggle, links } = setup();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toContain('Paramètres');
    const icon = toggle.querySelector('svg');
    expect(icon?.getAttribute('aria-hidden')).toBe('true');
    expect(icon?.getAttribute('focusable')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBe(links.id);
    expect(links.hidden).toBe(true);
    toggle.click(); fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(links.hidden).toBe(false);
    expect(links.querySelector('[role="menuitem"]')).toBeNull();
    expect(links.textContent).toContain('Types d’audition');
    expect(links.textContent).toContain('Lieu d’audition');
    toggle.click(); fixture.detectChanges();
    expect(links.hidden).toBe(true);
  });
  it('closes on Escape and restores focus to the disclosure', () => {
    const { fixture, root, toggle, links } = setup();
    toggle.click(); fixture.detectChanges();
    links.querySelector('a')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(links.hidden).toBe(true);
    expect(root.ownerDocument.activeElement).toBe(toggle);
  });
  it('closes after navigation and on an outside click', async () => {
    const { fixture, root, toggle, links } = setup();
    toggle.click(); fixture.detectChanges();
    // RouterLink handles clicks before native default cancellation. Complete the
    // real router transition so no async navigation survives fixture teardown.
    const link = links.querySelector('a')!;
    link.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/types-audition');
    expect(links.hidden).toBe(true);
    toggle.click(); fixture.detectChanges();
    root.querySelector('footer')!.click(); fixture.detectChanges();
    expect(links.hidden).toBe(true);
  });
  it('filters read permissions and removes an empty administration group', () => {
    scopes.set(['hearing-venues.read']);
    const { fixture, root, links } = setup();
    expect(links.querySelectorAll('a').length).toBe(1);
    expect(links.textContent).toContain('Lieu d’audition');
    scopes.set(['languages.read']);
    fixture.detectChanges();
    expect(links.querySelectorAll('a').length).toBe(1);
    expect(links.textContent).toContain('Langues');
    scopes.set(['hearing-types.write']);
    fixture.detectChanges();
    expect(root.querySelector('.administration-toggle')).toBeNull();
  });
  it('resets the disclosure when the session ends', () => {
    const { fixture, root, toggle } = setup();
    toggle.click(); fixture.detectChanges();
    authenticated.set(false); fixture.detectChanges();
    expect(root.querySelector('.administration')).toBeNull();
    authenticated.set(true); fixture.detectChanges();
    expect(root.querySelector('.administration-toggle')?.getAttribute('aria-expanded')).toBe('false');
  });
  it('translates the disclosure and venue link without changing their state', () => {
    const { fixture, toggle, links } = setup();
    toggle.click(); fixture.detectChanges();
    const i18n = TestBed.inject(I18nService);
    i18n.setLanguage('de'); fixture.detectChanges();
    expect(toggle.textContent).toContain('Einstellungen');
    expect(links.textContent).toContain('Anhörungsort');
    expect(links.textContent).toContain('Sprachen');
    i18n.setLanguage('it'); fixture.detectChanges();
    expect(toggle.textContent).toContain('Impostazioni');
    expect(links.textContent).toContain('Luogo di audizione');
    expect(links.textContent).toContain('Lingue');
    expect(links.hidden).toBe(false);
  });
});
