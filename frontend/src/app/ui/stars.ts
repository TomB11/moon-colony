import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Texts } from '../game/texts';

/** How well a shop, a restaurant, a park or an office is doing. */
@Component({
  selector: 'mc-stars',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span role="img" [attr.aria-label]="label()"
    >{{ '★'.repeat(count()) }}<i>{{ '★'.repeat(5 - count()) }}</i></span
  >`,
  styles: `
    span {
      color: var(--accent);
      font-size: 20px;
      letter-spacing: 2px;
      line-height: 1.2;
    }
    i {
      color: var(--raised-more);
      font-style: normal;
    }
  `,
})
export class Stars {
  readonly count = input.required<number>();
  private readonly texts = inject(Texts);
  protected readonly label = computed(() => this.texts.get('starsOf', { n: this.count() }));
}
