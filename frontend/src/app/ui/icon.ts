import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

const SHAPES = {
  money: {
    fill: 'none',
    d: 'M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zM12 7l1.5 3.2 3.5.4-2.6 2.4.7 3.5-3.1-1.8-3.1 1.8.7-3.5L7 10.6l3.5-.4z',
  },
  income: { fill: 'none', d: 'M12 2.5l7.5 8H15v4H9v-4H4.5zM6 17.5h12v4H6z' },
  colonists: {
    fill: 'none',
    d: 'M12 2.5a8 8 0 0 0-8 8v3a4 4 0 0 0 4 4v4h8v-4a4 4 0 0 0 4-4v-3a8 8 0 0 0-8-8zM7.5 9.5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v1.5a3 3 0 0 1-3 3h-3a3 3 0 0 1-3-3z',
  },
  housing: { fill: 'none', d: 'M2.5 20.5v-7a9.5 9.5 0 0 1 19 0v7zM9.5 20.5v-5a2.5 2.5 0 0 1 5 0v5z' },
  electricity: { fill: 'none', d: 'M13.5 2.5L4.5 13.5h6l-1.5 8 10-11.5h-6.5z' },
  water: { fill: 'none', d: 'M12 2.5c4 5 6.5 8 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10.5 8 7.5 12 2.5z' },
  morale: { fill: 'none', d: 'M12 20.5C5.5 16 2.5 12.5 2.5 8.5a5 5 0 0 1 9.5-2 5 5 0 0 1 9.5 2c0 4-3 7.5-9.5 12z' },
  needs: { fill: 'none', d: 'M4 10h16M5.5 10l1 9.5h11l1-9.5M8.5 10l2-6M15.5 10l-2-6' },
  pause: { fill: 'currentColor', d: 'M6.5 5h3.5v14H6.5zM14 5h3.5v14H14z' },
  check: { fill: 'none', d: 'M4.5 12.5l5 5L19.5 7' },
  missing: { fill: 'none', d: 'M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15z' },
  close: { fill: 'none', d: 'M6 6l12 12M18 6L6 18' },
} as const;

export type IconName = keyof typeof SHAPES;

@Component({
  selector: 'mc-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        [attr.d]="shape().d"
        [attr.fill]="shape().fill"
        fill-rule="evenodd"
        stroke="currentColor"
        stroke-width="1.7"
        stroke-linejoin="round"
        stroke-linecap="round"
      />
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      width: 24px;
      height: 24px;
    }
    svg {
      width: 100%;
      height: 100%;
    }
  `,
})
export class Icon {
  readonly name = input.required<IconName>();
  protected readonly shape = computed(() => SHAPES[this.name()]);
}
