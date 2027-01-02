import { Corner, Crossings, Point, Standing, Streets, cornerKey, onStreet } from './streets';

export type VehicleKind = 'car' | 'van' | 'truck';

const LENGTH: Record<VehicleKind, number> = { car: 0.225, van: 0.3, truck: 0.37 };
const TOP_SPEED: Record<VehicleKind, number> = { car: 0.62, van: 0.54, truck: 0.44 };
/** What each kind drives to, besides the rest of the town. */
const ERRANDS: Record<VehicleKind, string[]> = { car: [], van: ['shop', 'restaurant'], truck: ['regolith_mine'] };
/** The middle of a lane, from the middle of the street. */
const LANE = 0.058;
/** Where the line before a crossing is, from its middle. The zebra crossing lies behind it. */
const LINE = 0.21;
const LANE_LENGTH = 2 - 2 * LINE;
/** The least room between two vehicles in a lane. */
export const GAP = 0.07;
const SPEED_UP = 1.1;
/** How long a vehicle takes to appear or go, in seconds. */
const FADE = 0.6;

export interface Vehicle {
  kind: VehicleKind;
  length: number;
  from: Corner;
  to: Corner;
  /** Where it drives after `to`. */
  after: Corner;
  /** How far its middle is along the lane, or along the turn while it is `turning` on the crossing at `to`. */
  along: number;
  turning: boolean;
  speed: number;
  driven: number;
  at: Point;
  heading: number;
  /** From 0 to 1 while it appears, and back while it goes. */
  size: number;
  leaving: boolean;
  /** The way to its errand. */
  route: Corner[];
}

/** Which vehicles a town has. The most special ones come first, so a low limit still shows them. */
export function fleet(buildings: readonly Standing[], limit: number): VehicleKind[] {
  const standing = (types: string[]) => buildings.filter((b) => types.includes(b.type)).length;
  const all = Math.min(limit, Math.floor(buildings.length * 0.35));
  const trucks = Math.min(3, Math.ceil(standing(ERRANDS.truck) / 2));
  const vans = Math.min(4, Math.ceil(standing(ERRANDS.van) / 2));
  const kinds: VehicleKind[] = [
    ...Array<VehicleKind>(trucks).fill('truck'),
    ...Array<VehicleKind>(vans).fill('van'),
    ...Array<VehicleKind>(all).fill('car'),
  ];
  // With few vehicles allowed there is still one car among them.
  return all > 2 && trucks + vans >= all ? [...kinds.slice(0, all - 1), 'car'] : kinds.slice(0, all);
}

/** Moves the vehicles. They keep right, keep their distance and take crossings one at a time. */
export class TrafficFlow {
  vehicles: Vehicle[] = [];
  private streets = new Streets([]);

  constructor(
    private readonly crossings: Crossings,
    private readonly random: () => number,
  ) {}

  /** Follows the buildings: vehicles whose street is gone disappear, and new ones come while the limit allows. */
  show(buildings: readonly Standing[], limit: number): void {
    this.streets = new Streets(buildings);
    const wanted = fleet(buildings, limit);
    for (const vehicle of this.vehicles) {
      const place = wanted.indexOf(vehicle.kind);
      const stays =
        place >= 0 &&
        this.streets.isLive(vehicle.from, vehicle.to) &&
        (!vehicle.turning || this.streets.isLive(vehicle.to, vehicle.after));
      if (vehicle.leaving || !stays) {
        vehicle.leaving = true;
      } else {
        wanted.splice(place, 1);
        vehicle.route = [];
        if (!vehicle.turning) {
          vehicle.after = this.nextCorner(vehicle);
        }
      }
    }
    const lanes = this.streets.lanes();
    for (const kind of wanted) {
      this.addVehicle(kind, lanes);
    }
  }

  update(delta: number): void {
    for (const vehicle of this.vehicles) {
      vehicle.size = Math.min(1, Math.max(0, vehicle.size + (vehicle.leaving ? -delta : delta) / FADE));
      if (!vehicle.leaving) {
        this.drive(vehicle, delta);
      } else if (!vehicle.size && vehicle.turning) {
        this.crossings.open(vehicle.to);
      }
    }
    this.vehicles = this.vehicles.filter((v) => !v.leaving || v.size);
  }

  private addVehicle(kind: VehicleKind, lanes: [Corner, Corner][]): void {
    const length = LENGTH[kind];
    for (let attempt = 0; attempt < 12 && lanes.length; attempt++) {
      const [from, to] = lanes[Math.floor(this.random() * lanes.length)];
      const along = length / 2 + this.random() * (LANE_LENGTH - length);
      const free = this.inLane(from, to).every((v) => Math.abs(v.along - along) >= (v.length + length) / 2 + GAP);
      // A vehicle that is turning into this lane needs its beginning.
      if (!free || this.isAwaited(from, to)) {
        continue;
      }
      const vehicle: Vehicle = {
        kind,
        length,
        from,
        to,
        after: from,
        along,
        turning: false,
        speed: 0,
        driven: 0,
        at: { x: 0, z: 0 },
        heading: 0,
        size: 0,
        leaving: false,
        route: [],
      };
      vehicle.after = this.nextCorner(vehicle);
      this.place(vehicle);
      this.vehicles.push(vehicle);
      return;
    }
  }

  private drive(vehicle: Vehicle, delta: number): void {
    const end = vehicle.turning ? this.turnLength(vehicle) : LANE_LENGTH - vehicle.length / 2;
    const room = vehicle.turning ? Infinity : this.roomAhead(vehicle);
    const top = TOP_SPEED[vehicle.kind] * (vehicle.turning ? 0.75 : 1);
    vehicle.speed = Math.min(top, vehicle.speed + SPEED_UP * delta);
    const step = Math.max(0, Math.min(vehicle.speed * delta, room, end - vehicle.along));
    vehicle.along += step;
    vehicle.driven += step;
    if (step < vehicle.speed * delta * 0.5) {
      vehicle.speed = 0;
    }
    if (vehicle.along >= end - 1e-9) {
      if (vehicle.turning) {
        this.crossings.open(vehicle.to);
        [vehicle.from, vehicle.to] = [vehicle.to, vehicle.after];
        vehicle.turning = false;
        vehicle.along = vehicle.length / 2;
        vehicle.after = this.nextCorner(vehicle);
      } else if (this.mayCross(vehicle)) {
        this.crossings.close(vehicle.to);
        vehicle.turning = true;
        vehicle.along = 0;
      }
    }
    this.place(vehicle);
  }

  private inLane(from: Corner, to: Corner): Vehicle[] {
    const lane = cornerKey(from) + cornerKey(to);
    return this.vehicles.filter((v) => !v.turning && cornerKey(v.from) + cornerKey(v.to) === lane);
  }

  private isAwaited(from: Corner, to: Corner): boolean {
    const lane = cornerKey(from) + cornerKey(to);
    return this.vehicles.some((v) => v.turning && cornerKey(v.to) + cornerKey(v.after) === lane);
  }

  private roomAhead(vehicle: Vehicle): number {
    const ahead = this.inLane(vehicle.from, vehicle.to).filter((v) => v.along > vehicle.along);
    return Math.min(...ahead.map((v) => v.along - vehicle.along - (v.length + vehicle.length) / 2 - GAP));
  }

  private mayCross(vehicle: Vehicle): boolean {
    return (
      this.crossings.isFree(vehicle.to) &&
      this.inLane(vehicle.to, vehicle.after).every((v) => v.along - v.length / 2 >= vehicle.length + GAP)
    );
  }

  /** The next corner of its route. A new errand starts when the last one is done; nobody turns back in a street. */
  private nextCorner(vehicle: Vehicle): Corner {
    const { from, to } = vehicle;
    if (vehicle.route.length < 2) {
      vehicle.route = this.errand(vehicle);
    }
    const next = vehicle.route[1];
    vehicle.route = vehicle.route.slice(1);
    if (next && cornerKey(next) !== cornerKey(from) && this.streets.isLive(to, next)) {
      return next;
    }
    vehicle.route = [];
    const ways = this.streets.neighbours(to).filter((corner) => cornerKey(corner) !== cornerKey(from));
    return ways[Math.floor(this.random() * ways.length)] ?? from;
  }

  private errand({ kind, to }: Vehicle): Corner[] {
    const own = this.streets.buildings.filter((b) => ERRANDS[kind].includes(b.type));
    const places = own.length && this.random() < 0.6 ? own : this.streets.buildings;
    const goal = places[Math.floor(this.random() * places.length)];
    const side = () => (this.random() < 0.5 ? -1 : 1);
    return (goal && this.streets.route(to, [goal.col * 2 + side(), goal.row * 2 + side()])) ?? [];
  }

  /** The turn starts and ends with the whole vehicle outside the crossing. */
  private turn({ from, to, after, length }: Vehicle): [Point, Point, Point] {
    const start = onStreet(from, to, 2 - LINE - length / 2, LANE);
    const end = onStreet(to, after, LINE + length / 2, LANE);
    // Where the two lanes meet. Straight on, and when turning back, it is simply half way.
    const straight = from[0] === after[0] || from[1] === after[1];
    const comesAlongX = from[1] === to[1];
    const bend = straight
      ? { x: (start.x + end.x) / 2, z: (start.z + end.z) / 2 }
      : { x: comesAlongX ? end.x : start.x, z: comesAlongX ? start.z : end.z };
    return [start, bend, end];
  }

  private turnLength(vehicle: Vehicle): number {
    const [a, b, c] = this.turn(vehicle);
    // Close to the length of the curve: between the straight line and the way through the bend.
    return (2 * distance(a, c) + distance(a, b) + distance(b, c)) / 3;
  }

  private place(vehicle: Vehicle): void {
    const { from, to } = vehicle;
    if (!vehicle.turning) {
      vehicle.at = onStreet(from, to, LINE + vehicle.along, LANE);
      vehicle.heading = Math.atan2(to[0] - from[0], to[1] - from[1]);
      return;
    }
    const [a, b, c] = this.turn(vehicle);
    const t = Math.min(1, vehicle.along / this.turnLength(vehicle));
    const mix = (p: number, q: number, r: number) => (1 - t) ** 2 * p + 2 * t * (1 - t) * q + t * t * r;
    vehicle.at = { x: mix(a.x, b.x, c.x), z: mix(a.z, b.z, c.z) };
    const slope = (p: number, q: number, r: number) => (1 - t) * (q - p) + t * (r - q);
    vehicle.heading = Math.atan2(slope(a.x, b.x, c.x), slope(a.z, b.z, c.z));
  }
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
