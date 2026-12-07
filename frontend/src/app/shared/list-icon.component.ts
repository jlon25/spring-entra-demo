import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-list-icon',
  template: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    @switch (name()) {
      @case ('eye') { <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/> }
      @case ('edit') { <path d="m16 3 5 5-12 12-6 1 1-6Z M14 5l5 5"/> }
      @case ('play') { <path class="solid" d="M6 3 21 12 6 21Z"/> }
      @case ('pause') { <path class="solid" d="M5 3h5v18H5ZM14 3h5v18h-5Z"/> }
    }
  </svg>`,
  styles: [`:host { display: inline-flex; flex: none; width: 1.125rem; height: 1.125rem; } svg { width: 100%; height: 100%; fill: none; stroke: currentColor; stroke-width: 1.8; } .solid { fill: currentColor; stroke: none; }`],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ListIconComponent {
  readonly name = input.required<'eye' | 'edit' | 'play' | 'pause'>();
}
