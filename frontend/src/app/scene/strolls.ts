import { Corner, Crossings, Point, Standing, Streets, onStreet } from './streets';

/** The middle of the pavement, from the middle of the street. */
export const PAVEMENT = 0.142;
const SPEED = 0.27;
/** How fast people turn and how fast they fall into step, per second. */
const TURN = 9;
const FADE = 0.5;
const HOMES = ['housing_module'];
const SERVICES = ['shop', 'restaurant', 'park', 'school'];
/** Where people work, by what they wear. */
const WORK: Record<Outfit, string[]> = {
  everyday: ['shop', 'restaurant', 'school', 'city_hall', 'water_pump'],
  work: ['regolith_mine', 'solar_plant', 'water_pump'],
  office: ['small_office', 'office_tower', 'company_hq', 'city_hall'],
};

export type Outfit = 'everyday' | 'work' | 'office';

/** One straight walk of a trip. */
interface Step extends Point {
  /** The street it belongs to. */
  from: Corner;
  to: Corner;
  /** The crossing it leads over. */
  over?: Corner;
  /** Where the person is then, and for how long. */
  visit?: string;
}

export interface Person {
  outfit: Outfit;
  at: Point;
  heading: number;
  /** All the way walked so far, which moves the legs. */
  walked: number;
  /** From 0, standing, to 1, in full stride. */
  gait: number;
  /** From 0 to 1 while somebody appears or goes. */
  size: number;
  /** The street the person is in, in the direction of walking. */
  from: Corner;
  to: Corner;
  /** The building at whose door the person stands. */
  visiting: string | null;
  waiting: number;
  pace: number;
  /** A little nearer to or further from the houses than others. */
  aside: number;
  atHome: boolean;
  over: Corner | null;
  steps: Step[];
  leaving: boolean;
}

/** Walks the people between homes, services and work, on the right-hand pavement and over the crossings. */
export class Strolls {
  people: Person[] = [];
  private streets = new Streets([]);
  private made = 0;

  constructor(
    private readonly crossings: Crossings,
    private readonly random: () => number,
  ) {}

  show(count: number, buildings: readonly Standing[], limit: number): void {
    this.streets = new Streets(buildings);
    const wanted = buildings.length ? Math.min(count, limit) : 0;
    this.people.splice(wanted).forEach((person) => this.stepOff(person));
    for (const person of this.people) {
      const here = person.steps[0];
      const live = (step: Step) => this.streets.isLive(step.from, step.to);
      if (!this.streets.isLive(person.from, person.to) || (here && !live(here))) {
        person.leaving = true;
      } else {
        // The rest of this street is still good; the way after it is planned again.
        const street = here ?? person;
        person.steps = person.steps.filter((step) => step.from === street.from && step.to === street.to);
      }
    }
    while (this.people.length < wanted) {
      this.people.push(this.appear());
    }
  }

  update(delta: number): void {
    this.people.forEach((person, i) => {
      if (person.leaving) {
        person.size = Math.max(0, person.size - delta / FADE);
        if (!person.size) {
          this.stepOff(person);
          this.people[i] = this.appear(person.outfit);
        }
        return;
      }
      person.size = Math.min(1, person.size + delta / FADE);
      this.walk(person, delta);
    });
  }

  private stepOff(person: Person): void {
    if (person.over) {
      this.crossings.leave(person.over);
      person.over = null;
    }
  }

  private appear(outfit?: Outfit): Person {
    const lanes = this.streets.lanes().filter(([a, b]) => this.hasHomes || (nearHall(a) && nearHall(b)));
    const [from, to] = lanes[Math.floor(this.random() * lanes.length)] ?? this.streets.lanes()[0];
    const aside = PAVEMENT + (this.random() - 0.5) * 0.02;
    const person: Person = {
      outfit: outfit ?? (['everyday', 'work', 'everyday', 'office', 'everyday'] as const)[this.made++ % 5],
      at: onStreet(from, to, PAVEMENT + this.random() * (2 - 2 * PAVEMENT), aside),
      heading: Math.atan2(to[0] - from[0], to[1] - from[1]),
      walked: this.random(),
      gait: 0,
      size: 0,
      from,
      to,
      visiting: null,
      waiting: 0,
      pace: SPEED * (0.85 + this.random() * 0.3),
      aside,
      atHome: this.random() < 0.5,
      over: null,
      steps: [],
      leaving: false,
    };
    person.steps = [{ ...onStreet(from, to, 2 - PAVEMENT, aside), from, to }];
    return person;
  }

  private walk(person: Person, delta: number): void {
    if (person.waiting > 0) {
      person.waiting -= delta;
      person.gait = Math.max(0, person.gait - delta * 5);
      if (person.waiting <= 0) {
        person.visiting = null;
      }
      return;
    }
    if (!person.steps.length) {
      person.steps = this.plan(person);
    }
    const step = person.steps[0];
    const [dx, dz] = [step.x - person.at.x, step.z - person.at.z];
    const left = Math.hypot(dx, dz);
    if (step.over && !person.over && left > 1e-6) {
      if (this.crossings.hasVehicle(step.over)) {
        person.gait = Math.max(0, person.gait - delta * 5);
        return;
      }
      this.crossings.enter(step.over);
      person.over = step.over;
    }
    const way = Math.min(left, person.pace * delta);
    if (left > 1e-6) {
      person.at = { x: person.at.x + (dx / left) * way, z: person.at.z + (dz / left) * way };
      const turn = Math.atan2(dx, dz) - person.heading;
      const shortest = Math.atan2(Math.sin(turn), Math.cos(turn));
      person.heading += shortest * Math.min(1, TURN * delta);
    }
    person.walked += way;
    person.gait = Math.min(1, person.gait + delta * 5);
    if (way >= left - 1e-6) {
      this.stepOff(person);
      [person.from, person.to] = [step.from, step.to];
      person.steps.shift();
      if (step.visit) {
        person.visiting = step.visit;
        person.waiting = 2 + this.random() * 4;
      }
    }
  }

  /** The way from the end of this street to the next door, and past it to the next corner. */
  private plan(person: Person): Step[] {
    const goal = this.nextGoal(person);
    // The door looks to the front. On the right-hand pavement people pass it from the right to the left.
    const [before, after]: Corner[] = goal
      ? [
          [goal.col * 2 + 1, goal.row * 2 + 1],
          [goal.col * 2 - 1, goal.row * 2 + 1],
        ]
      : [person.to, person.to];
    const route = goal && this.streets.route(person.to, before);
    if (goal && route) {
      const corners = [...route, after];
      return corners.slice(1).flatMap((to, i) => {
        const last = i === corners.length - 2;
        return this.along(person, corners[i], to, last ? goal.type : undefined);
      });
    }
    const ways = this.streets.neighbours(person.to).filter((corner) => this.hasHomes || nearHall(corner));
    const next = ways[Math.floor(this.random() * ways.length)] ?? person.from;
    return this.along(person, person.to, next);
  }

  private along({ aside }: Person, from: Corner, to: Corner, visit?: string): Step[] {
    const place = (along: number): Point => onStreet(from, to, along, aside);
    return [
      { ...place(PAVEMENT), from, to, over: from },
      ...(visit ? [{ ...place(0.75 + this.random() * 0.5), from, to, visit }] : []),
      { ...place(2 - PAVEMENT), from, to },
    ];
  }

  private get hasHomes(): boolean {
    return this.streets.buildings.some((b) => HOMES.includes(b.type));
  }

  /** From home to a service or to work, and from there home. Null for a walk without a goal. */
  private nextGoal(person: Person): Standing | null {
    const standing = (types: string[]) => this.streets.buildings.filter((b) => types.includes(b.type));
    const pick = (from: Standing[]) => from[Math.floor(this.random() * from.length)] ?? null;
    const homes = standing(HOMES);
    if (!homes.length) {
      return this.random() < 0.5 ? pick(standing(['city_hall'])) : null;
    }
    person.atHome = !person.atHome;
    if (person.atHome) {
      return pick(homes);
    }
    const work = standing(WORK[person.outfit]);
    const services = standing(SERVICES);
    return pick(work.length && this.random() < 0.55 ? work : services) ?? pick(work) ?? pick(standing(['city_hall']));
  }
}

const nearHall = ([x, z]: Corner) => Math.abs(x) === 1 && Math.abs(z) === 1;
