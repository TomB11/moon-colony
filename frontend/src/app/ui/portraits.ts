import { Injectable, computed, inject } from '@angular/core';
import { GameStore } from '../game/game-store';
import { drawPortraits } from '../scene/moon-scene';

/** Pictures of all buildings of the game, drawn once. Empty without WebGL, when the map already explains the problem. */
@Injectable({ providedIn: 'root' })
export class Portraits {
  private readonly store = inject(GameStore);

  readonly all = computed<Record<string, string>>(() => {
    try {
      return drawPortraits((this.store.game()?.buildings ?? []).map((b) => b.id));
    } catch {
      return {};
    }
  });
}
