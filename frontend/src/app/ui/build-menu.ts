import { ChangeDetectionStrategy, Component, ElementRef, computed, inject } from '@angular/core';
import { GameStore } from '../game/game-store';
import { BuildingType } from '../game/model';
import { Texts } from '../game/texts';
import { Icon } from './icon';
import { Portraits } from './portraits';

/** The buildings to choose from, each with its picture and price. */
@Component({
  selector: 'mc-build-menu',
  imports: [Icon],
  host: { '(wheel)': 'scroll($event)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="row" role="group" [attr.aria-label]="texts.get('buildMenu')">
      @for (type of types(); track type.id) {
        <button
          type="button"
          class="caption"
          [class.first]="$index && type.category !== types()[$index - 1].category"
          [class.on]="store.blueprint() === type"
          [class.poor]="type.cost > (store.colony()?.money ?? 0)"
          [attr.aria-pressed]="store.blueprint() === type"
          (click)="store.chooseBlueprint(store.blueprint() === type ? null : type)"
        >
          <img [src]="portraits.all()[type.id]" alt="" width="124" height="84" />
          <span class="name">{{ texts.name(type) }}</span>
          <span class="cost"><mc-icon name="money" />{{ texts.number(type.cost) }}</span>
        </button>
      }
    </div>
  `,
  styleUrl: './build-menu.scss',
})
export class BuildMenu {
  protected readonly store = inject(GameStore);
  protected readonly texts = inject(Texts);
  protected readonly portraits = inject(Portraits);

  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** The row has no scroll bar, so an ordinary wheel moves it sideways. */
  protected scroll(event: WheelEvent): void {
    this.element.scrollLeft += event.deltaY;
  }

  /** Buildings of one category stand together, in the order in which the categories first appear. */
  protected readonly types = computed<BuildingType[]>(() => {
    const all = this.store.buildable();
    const order = [...new Set(all.map((b) => b.category))];
    return [...all].sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
  });
}
