import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Texts } from '../game/texts';
import { Icon, IconName } from './icon';

/** A gain or a loss: always with its sign, green or red. */
@Component({
  selector: 'mc-amount',
  imports: [Icon],
  host: { '[class]': 'kind()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (icon(); as icon) {
      <mc-icon [name]="icon" />
    }
    {{ texts.signed(value()) }}`,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      align-items: center;
      gap: 3px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    :host(.gain) {
      color: var(--good);
    }
    :host(.loss) {
      color: var(--bad);
    }
    mc-icon {
      width: 17px;
      height: 17px;
    }
  `,
})
export class Amount {
  readonly value = input.required<number>();
  readonly icon = input<IconName>();
  protected readonly texts = inject(Texts);
  /** Follows the figure as it is written, which is rounded down. */
  protected readonly kind = computed(() => {
    const shown = Math.floor(this.value());
    return shown > 0 ? 'gain' : shown < 0 ? 'loss' : 'none';
  });
}
