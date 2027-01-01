import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { GameStore } from '../game/game-store';
import { BuildingType, CITY_HALL, Condition, Effect, NeighbourChange, Plot } from '../game/model';
import { TextKey, Texts } from '../game/texts';
import { Verdict, verdict } from '../game/verdict';
import { Icon, IconName } from './icon';
import { Stars } from './stars';

interface Row {
  icon: IconName;
  label: string;
  value: string;
  good: boolean;
  /** The figure after an upgrade. */
  next?: string;
}

const FIGURES = ['income', 'housing', 'electricity', 'water'] as const;
type Figure = (typeof FIGURES)[number];

const REASONS: { field: keyof Effect; key: TextKey; icon: IconName }[] = [
  { field: 'industryTogether', key: 'industryTogether', icon: 'income' },
  { field: 'dustOnSolar', key: 'dustOnSolar', icon: 'electricity' },
];

const LEGEND: { kind: Verdict; key: TextKey }[] = [
  { kind: 'better', key: 'plotBetter' },
  { kind: 'worse', key: 'plotWorse' },
  { kind: 'banned', key: 'plotBanned' },
];

/** What a building does: before it is built, or when the player picks one that already stands. */
/** Which neighbours give a star, as the rules of the stars in balance.json say. Offices share one text. */
const BESIDE: Record<string, TextKey> = {
  shop: 'besideShop',
  restaurant: 'besideRestaurant',
  park: 'besidePark',
};

@Component({
  selector: 'mc-building-card',
  imports: [Icon, Stars],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (type(); as type) {
      <section class="caption" [attr.aria-label]="texts.name(type)">
        <header>
          <h2>{{ texts.name(type) }}</h2>
          <button type="button" class="close" [attr.aria-label]="texts.get('close')" (click)="close()">
            <mc-icon name="close" />
          </button>
        </header>
        @if (standing(); as standing) {
          <p class="level">{{ texts.get('level', { n: standing.level, max: topLevel() }) }}</p>
        } @else {
          <p class="price">
            <mc-icon name="money" />{{ texts.get('cost') }} <strong>{{ texts.number(type.cost) }}</strong>
          </p>
        }
        <p class="heading">{{ heading() }}</p>
        <ul class="figures">
          @for (effect of effects(); track effect.label) {
            <li>
              <mc-icon [name]="effect.icon" />
              <span>{{ effect.label }}</span>
              <strong [class.good]="effect.good" [class.bad]="!effect.good">{{ effect.value }}</strong>
              @if (effect.next) {
                <strong class="next" [class.good]="effect.good" [class.bad]="!effect.good">{{ effect.next }}</strong>
              }
            </li>
          }
        </ul>
        @if (reasons().length) {
          <ul class="reasons">
            @for (reason of reasons(); track reason.key) {
              <li>
                <span>{{ texts.get(reason.key) }}</span>
                <span class="amount" [class.good]="reason.good" [class.bad]="!reason.good">
                  <mc-icon [name]="reason.icon" />{{ reason.value }}
                </span>
              </li>
            }
          </ul>
        }
        @if (home(); as home) {
          <p class="title">{{ texts.get('homeTitle', { n: texts.number(home.morale) }) }}</p>
          <ul class="wants">
            @for (want of wants(); track want.name) {
              <li [class.met]="want.met"><mc-icon [name]="want.met ? 'check' : 'missing'" />{{ want.name }}</li>
            }
          </ul>
        }
        @if (stars(); as stars) {
          <div class="title"><mc-stars [count]="stars.count" /></div>
          @if (type.income) {
            <p class="soft">{{ texts.get('starsEarn', { n: stars.earningFactor * 100 }) }}</p>
          }
        }
        @if (parts().length) {
          <ul class="reasons">
            @for (part of parts(); track part.key) {
              <li>
                <span>{{ texts.get(part.key) }}</span>
                <strong [class.good]="part.good" [class.bad]="!part.good">{{ part.value }}</strong>
              </li>
            }
          </ul>
        }
        @if (home()?.missing?.length) {
          <p class="soft">{{ texts.get('missingHint') }}</p>
        }
        @if (neighbours().length) {
          <p class="heading">{{ texts.get('neighboursTitle') }}</p>
          <ul class="reasons">
            @for (change of neighbours(); track change.key) {
              <li [class.good]="change.good" [class.bad]="!change.good">{{ change.text }}</li>
            }
          </ul>
        }
        @if (conditions().length) {
          <p class="heading">{{ texts.get('upgradeNeeds') }}</p>
          <ul class="conditions">
            @for (condition of conditions(); track condition.text) {
              <li [class.met]="condition.met">
                <mc-icon [name]="condition.met ? 'check' : 'missing'" />
                <span>{{ condition.text }}</span>
              </li>
            }
          </ul>
        }
        @if (willWant(); as names) {
          <p class="soft">{{ texts.get('willWant', { names }) }}</p>
        }
        @if (warning(); as warning) {
          <p class="warning">{{ warning }}</p>
        }
        @if (standing(); as standing) {
          @if (upgradeCost(); as cost) {
            <button type="button" class="action main" [disabled]="!upgradeReady()" (click)="store.upgrade(standing)">
              {{ texts.get('upgrade', { n: texts.number(cost) }) }}
            </button>
          } @else {
            <p>{{ texts.get('topLevel') }}</p>
          }
          @if (type.id === hall) {
            <p class="note">{{ texts.get('cityHallNote') }}</p>
          } @else {
            <button type="button" class="action" (click)="demolish(standing)">
              {{ sure() ? texts.get('demolishSure') : texts.get('demolish', { n: refund() }) }}
            </button>
          }
        } @else {
          @if (!store.pointedPreview()) {
            <p>{{ texts.get('pickPlot') }}</p>
          } @else if (touch && !store.pointedPreview()?.refusal && !tooExpensive()) {
            <p>{{ texts.get('tapAgain') }}</p>
          }
          @if (legend().length) {
            <ul class="legend">
              @for (entry of legend(); track entry.key) {
                <li><i [class]="entry.kind"></i>{{ texts.get(entry.key) }}</li>
              }
            </ul>
          }
        }
      </section>
    }
  `,
  styles: `
    section {
      width: 286px;
      padding: 13px 15px 15px;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: start;
      gap: 8px;
    }
    .close {
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      margin: -5px -7px 0 0;
      border: 0;
      border-radius: 5px;
      background: none;
    }
    .close:hover {
      background: var(--raised-more);
    }
    ul {
      margin: 3px 0 10px;
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 2px 0;
    }
    li span {
      flex: 1;
    }
    li mc-icon {
      width: 20px;
      height: 20px;
    }
    .good {
      color: var(--good);
    }
    .bad {
      color: var(--bad);
    }
    .warning {
      margin-bottom: 8px;
      padding: 7px 10px;
      border-radius: 5px;
      background: var(--bad-field);
    }
    .action {
      width: 100%;
      margin-top: 8px;
    }
    .price {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 4px;
    }
    .price mc-icon {
      width: 20px;
      height: 20px;
    }
    .price strong {
      margin-left: auto;
    }
    .heading {
      margin-top: 8px;
      font-size: 13px;
    }
    .title {
      margin-top: 8px;
      font-weight: 600;
    }
    .soft {
      margin-bottom: 6px;
      color: var(--text-soft);
      font-size: 13px;
    }
    .wants {
      display: flex;
      flex-wrap: wrap;
      gap: 0 14px;
      margin-bottom: 4px;
    }
    .wants mc-icon {
      color: var(--bad);
    }
    .wants .met mc-icon {
      color: var(--good);
    }
    .next {
      min-width: 52px;
      padding: 0 7px;
      border-radius: 4px;
      background: var(--raised);
      text-align: right;
    }
    .reasons,
    .conditions {
      padding-top: 6px;
      border-top: var(--line);
      font-size: 14px;
    }
    .conditions {
      border: 0;
      padding-top: 0;
    }
    li .amount {
      display: inline-flex;
      flex: none;
      align-items: center;
      gap: 3px;
    }
    .amount mc-icon,
    .conditions mc-icon {
      width: 17px;
      height: 17px;
    }
    .conditions mc-icon {
      color: var(--text-soft);
    }
    .conditions .met mc-icon {
      color: var(--good);
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 2px 14px;
      margin-bottom: 0;
      font-size: 13px;
    }
    .legend i {
      width: 12px;
      height: 12px;
      border-radius: 2px;
    }
    .legend .better {
      background: #4f9a5c;
    }
    .legend .worse {
      background: #c99a3c;
    }
    .legend .banned {
      background: #a8382f;
    }
    .note {
      margin-top: 10px;
    }
    @media (max-width: 760px) {
      section {
        width: auto;
      }
      /* The card covers a part of the dome here, so it stays low. */
      .figures,
      .conditions {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0 18px;
      }
      .figures li,
      .reasons li {
        padding: 0;
        font-size: 14px;
      }
    }
  `,
})
export class BuildingCard {
  protected readonly store = inject(GameStore);
  protected readonly texts = inject(Texts);
  protected readonly hall = CITY_HALL;
  protected readonly sure = signal(false);
  protected readonly touch = matchMedia('(hover: none)').matches;

  protected readonly standing = computed(() => (this.store.blueprint() ? null : this.store.selectedBuilding()));

  protected readonly type = computed<BuildingType | null>(() => {
    const standing = this.standing();
    return this.store.blueprint() ?? (standing && this.store.type(standing.type)) ?? null;
  });

  protected readonly topLevel = computed(() => (this.type()?.upgradeCosts.length ?? 0) + 1);

  /** Null at the top level, and for a building that does not stand yet. */
  private readonly upgrade = computed(() => this.standing()?.upgrade ?? null);
  protected readonly upgradeCost = computed(() => this.upgrade()?.cost ?? null);
  protected readonly upgradeReady = computed(
    () => !this.tooExpensive() && !!this.upgrade()?.conditions.every((c) => c.met),
  );

  protected readonly heading = computed(() => {
    const standing = this.standing();
    if (standing?.upgrade) {
      return this.texts.get('change', { n: standing.level + 1 });
    }
    return this.texts.get(this.store.pointedPreview()?.effect ? 'onThisPlot' : 'eachDay');
  });

  /** What the building gives now, or would give on the plot the player points at. */
  private readonly gives = computed<Record<Figure, number> & Partial<Effect>>(
    () => this.standing()?.gives ?? this.store.pointedPreview()?.effect ?? this.type()!,
  );

  protected readonly effects = computed<Row[]>(() => {
    const type = this.type();
    if (!type) {
      return [];
    }
    const gives = this.gives();
    const change = this.upgrade()?.effect;
    return FIGURES.filter((key) => type[key] || gives[key] || change?.[key]).map((key): Row => ({
      icon: key,
      label: this.texts.get(key),
      value: this.texts.signed(gives[key]) || '0',
      good: (gives[key] || type[key]) > 0,
      next: change && this.texts.signed(gives[key] + change[key]),
    }));
  });

  /** The mood and the stars of the building, or what it would have on the plot the player points at. */
  protected readonly home = computed(() => (this.standing() ?? this.store.pointedPreview())?.home ?? null);
  protected readonly stars = computed(() => (this.standing() ?? this.store.pointedPreview())?.stars ?? null);

  protected readonly wants = computed(() => {
    const home = this.home();
    return (home?.wants ?? []).map((id) => ({ name: this.nameOf(id), met: !home!.missing.includes(id) }));
  });

  /** What morale and stars are made of. */
  protected readonly parts = computed(() => {
    const [home, stars] = [this.home(), this.stars()];
    const parts: [TextKey, number | undefined][] = [
      ['partServices', home?.services],
      ['partUnmet', home?.unmet],
      ['partSchool', home?.school],
      ['partIndustry', home?.industry || stars?.industry],
      ['partShortage', home?.shortage],
      ['starsHomes', stars?.homes],
      [BESIDE[this.type()?.id ?? ''] ?? 'besideOffice', stars?.companions],
    ];
    return parts.flatMap(([key, amount]) =>
      amount ? [{ key, value: this.texts.signed(amount), good: amount > 0 }] : [],
    );
  });

  /** Standing buildings that would feel the new building or the upgrade. */
  protected readonly neighbours = computed(() => {
    const changes = this.standing() ? this.upgrade()?.neighbours : this.store.pointedPreview()?.neighbours;
    return (changes ?? []).map((change) => this.describeChange(change));
  });

  /** What a larger home will ask for that it does not have yet. */
  protected readonly willWant = computed(() => {
    const now = this.home()?.missing ?? [];
    return (this.upgrade()?.home?.missing ?? [])
      .filter((id) => !now.includes(id))
      .map((id) => this.nameOf(id))
      .join(', ');
  });

  /** Which part of the figures comes from mines. */
  protected readonly reasons = computed(() => {
    const gives = this.type() && this.gives();
    return REASONS.flatMap(({ field, key, icon }) => {
      const amount = gives?.[field] ?? 0;
      return amount ? [{ key, icon, value: this.texts.signed(amount), good: amount > 0 }] : [];
    });
  });

  protected readonly conditions = computed(() =>
    (this.upgrade()?.conditions ?? []).map((condition) => ({ met: condition.met, text: this.describe(condition) })),
  );

  /** The colours that are on the map right now. */
  protected readonly legend = computed(() => {
    const shown = new Set(this.store.plotPreviews().map(verdict));
    return LEGEND.filter(({ kind }) => shown.has(kind));
  });

  protected readonly refund = computed(() => {
    const type = this.type();
    const upgrades = type?.upgradeCosts.slice(0, (this.standing()?.level ?? 1) - 1) ?? [];
    const spent = upgrades.reduce((sum, cost) => sum + cost, type?.cost ?? 0);
    return this.texts.number(spent * (this.store.game()?.demolishRefund ?? 0));
  });

  private readonly price = computed(() => (this.standing() ? this.upgradeCost() : (this.type()?.cost ?? null)));
  protected readonly tooExpensive = computed(() => (this.price() ?? 0) > (this.store.colony()?.money ?? 0));

  /** The first thing that speaks against building or upgrading this now. */
  protected readonly warning = computed<string | null>(() => {
    const type = this.type();
    const colony = this.store.colony();
    const price = this.price();
    if (!type || !colony || price === null) {
      return null;
    }
    const preview = this.standing() ? null : this.store.pointedPreview();
    if (preview?.refusal) {
      const other = preview.tooCloseTo && this.store.type(preview.tooCloseTo);
      return other
        ? this.texts.get('tooCloseTo', { name: this.texts.name(other) })
        : this.texts.refusal(preview.refusal);
    }
    const first = type.requiresBuilding;
    if (!this.standing() && first && !colony.buildings.some((b) => b.type === first)) {
      return this.texts.get('buildFirst', { name: this.nameOf(first) });
    }
    if (this.tooExpensive()) {
      return this.texts.get('tooExpensive', { n: this.texts.number(Math.ceil(price - colony.money)) });
    }
    const change = this.upgrade()?.effect ?? preview?.effect ?? type;
    const missing = (['electricity', 'water'] as const)
      .filter((key) => change[key] < 0 && colony.stats[key].balance + change[key] < 0)
      .map((key) => this.texts.get(key).toLowerCase());
    return missing.length ? this.texts.get('causesShortage', { n: missing.join(', ') }) : null;
  });

  constructor() {
    effect(() => {
      this.store.selectedPlot();
      this.sure.set(false);
    });
  }

  private nameOf(id: string): string {
    const type = this.store.type(id);
    return type ? this.texts.name(type) : this.texts.get('laterBuilding');
  }

  private describeChange(change: NeighbourChange) {
    const { type, row, col, moraleFrom, moraleTo, starsFrom, starsTo } = change;
    const [key, from, to] =
      moraleFrom !== null && moraleTo !== null
        ? (['moraleChange', moraleFrom, moraleTo] as const)
        : (['starsChange', starsFrom ?? 0, starsTo ?? 0] as const);
    const values = { name: this.nameOf(type), from: this.texts.number(from), to: this.texts.number(to) };
    return { key: `${row},${col}`, good: to > from, text: this.texts.get(key, values) };
  }

  private describe({ kind, need, have, of, later }: Condition): string {
    const text = this.texts.get(kind, {
      n: this.texts.number(need),
      have: this.texts.number(Math.min(have, need)),
      names: of.map((id) => this.nameOf(id)).join(', '),
    });
    return later ? `${text} (${this.texts.get('later')})` : text;
  }

  protected demolish(plot: Plot): void {
    if (this.sure()) {
      void this.store.demolish(plot);
    } else {
      this.sure.set(true);
    }
  }

  protected close(): void {
    this.store.chooseBlueprint(null);
  }
}
