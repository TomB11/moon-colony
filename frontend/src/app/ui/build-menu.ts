import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GameStore } from '../game/game-store';
import { BuildingType, CITY_HALL } from '../game/model';
import { Texts } from '../game/texts';
import { drawPortraits } from '../scene/moon-scene';
import { Icon } from './icon';

/** The buildings to choose from, as a row of mission patches. */
@Component({
  selector: 'mc-build-menu',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="row" role="group" [attr.aria-label]="texts.get('buildMenu')">
      @for (type of types(); track type.id) {
        <button
          type="button"
          [class.on]="store.blueprint() === type"
          [class.poor]="type.cost > (store.colony()?.money ?? 0)"
          [attr.aria-pressed]="store.blueprint() === type"
          (click)="store.chooseBlueprint(store.blueprint() === type ? null : type)"
        >
          <span class="patch" [attr.data-category]="type.category">
            <img [src]="portraits()[type.id]" alt="" width="92" height="92" />
          </span>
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

  protected readonly types = computed<BuildingType[]>(() =>
    (this.store.game()?.buildings ?? []).filter((b) => b.id !== CITY_HALL),
  );

  protected readonly portraits = computed<Record<string, string>>(() => {
    try {
      return drawPortraits(this.types().map((t) => t.id));
    } catch {
      return {}; // Without WebGL the map already explains the problem.
    }
  });
}
