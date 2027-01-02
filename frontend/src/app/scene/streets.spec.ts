import { describe, expect, it } from 'vitest';
import { Corner, Streets, cornerKey } from './streets';
import { seeded } from './seeded';
import { Crossings, Standing } from './streets';
import { GAP, TrafficFlow, VehicleKind, fleet } from './traffic-flow';

const at = (type: string, row: number, col: number): Standing => ({ type, row, col });
const HALL = at('city_hall', 0, 0);
/** A full block of three by three plots. */
const BLOCK = [-1, 0, 1].flatMap((row) =>
  [-1, 0, 1].map((col) =>
    row || col ? at(row > 0 ? 'shop' : col > 0 ? 'regolith_mine' : 'housing_module', row, col) : HALL,
  ),
);

describe('Streets', () => {
  it('are live only where a building stands beside them', () => {
    const streets = new Streets([HALL]);
    expect(streets.isLive([-1, -1], [1, -1])).toBe(true);
    expect(streets.isLive([1, -1], [-1, -1])).toBe(true);
    expect(streets.isLive([1, 1], [3, 1])).toBe(false);
    expect(streets.isLive([-1, -1], [1, 1])).toBe(false);
    expect(new Streets([HALL, at('park', 0, 1)]).isLive([1, 1], [3, 1])).toBe(true);
  });

  it('lead along live streets by the shortest way', () => {
    const streets = new Streets([HALL, at('park', 0, 1)]);
    const route = streets.route([-1, -1], [3, 1])!;
    expect(route[0]).toEqual([-1, -1]);
    expect(route.at(-1)).toEqual([3, 1]);
    expect(route.length).toBe(4);
    route.slice(1).forEach((corner, i) => expect(streets.isLive(route[i], corner)).toBe(true));
    expect(streets.route([1, 1], [1, 1])).toEqual([[1, 1]]);
  });

  it('do not join parts that stand apart', () => {
    expect(new Streets([HALL, at('park', 0, 3)]).route([1, 1], [5, 1])).toBeNull();
  });
});

describe('the fleet', () => {
  const count = (kinds: VehicleKind[], kind: VehicleKind) => kinds.filter((k) => k === kind).length;

  it('has vans only for shops and restaurants and trucks only for mines', () => {
    const homes = [HALL, ...[1, 2, 3, 4].map((col) => at('housing_module', 0, col))];
    expect(new Set(fleet(homes, 14))).toEqual(new Set(['car']));
    expect(count(fleet([...homes, at('restaurant', 1, 0)], 14), 'van')).toBe(1);
    expect(count(fleet([...homes, at('regolith_mine', 1, 0)], 14), 'truck')).toBe(1);
  });

  it('grows with the town up to the limit, and a lone City Hall has none', () => {
    expect(fleet([HALL], 14)).toEqual([]);
    const town = Array.from({ length: 81 }, (_, i) => at('housing_module', i % 9, Math.floor(i / 9)));
    expect(fleet(town, 14).length).toBe(14);
    expect(fleet(town, 6).length).toBe(6);
    expect(fleet(town.slice(0, 12), 14).length).toBeLessThan(14);
  });
});

describe('TrafficFlow', () => {
  const run = (flow: TrafficFlow, seconds: number, check: () => void = () => {}) => {
    for (let t = 0; t < seconds * 20; t++) {
      flow.update(0.05);
      check();
    }
  };
  const open = (buildings = BLOCK, limit = 14, crossings = new Crossings()) => {
    const flow = new TrafficFlow(crossings, seeded(3));
    flow.show(buildings, limit);
    return flow;
  };

  it('keeps vehicles apart in every lane and lets one at a time over a crossing', () => {
    const flow = open();
    expect(flow.vehicles.length).toBeGreaterThan(2);
    run(flow, 120, () => {
      const lanes = new Map<string, typeof flow.vehicles>();
      for (const v of flow.vehicles) {
        const place = v.turning ? `over ${cornerKey(v.to)}` : `${cornerKey(v.from)} ${cornerKey(v.to)}`;
        lanes.set(place, [...(lanes.get(place) ?? []), v]);
      }
      for (const [place, inside] of lanes) {
        if (place.startsWith('over')) {
          expect(inside.length, place).toBe(1);
        }
        inside.sort((a, b) => a.along - b.along);
        inside.slice(1).forEach((v, i) => {
          const room = v.along - inside[i].along - (v.length + inside[i].length) / 2;
          expect(room).toBeGreaterThan(GAP - 1e-6);
        });
      }
    });
  });

  it('never stops for good', () => {
    const flow = open();
    const before = flow.vehicles.map((v) => v.driven);
    run(flow, 60);
    flow.vehicles.forEach((v, i) => expect(v.driven - before[i]).toBeGreaterThan(2));
  });

  it('moves smoothly and only along live streets', () => {
    const flow = open();
    const streets = new Streets(BLOCK);
    let last = flow.vehicles.map((v) => ({ ...v.at }));
    run(flow, 60, () => {
      flow.vehicles.forEach((v, i) => {
        expect(Math.hypot(v.at.x - last[i].x, v.at.z - last[i].z)).toBeLessThan(0.06);
        expect(streets.isLive(v.from, v.to)).toBe(true);
      });
      last = flow.vehicles.map((v) => ({ ...v.at }));
    });
  });

  it('waits at a crossing while people walk over it', () => {
    const crossings = new Crossings();
    const flow = open(BLOCK, 14, crossings);
    for (const x of [-3, -1, 1, 3]) {
      for (const z of [-3, -1, 1, 3]) {
        crossings.enter([x, z] as Corner);
      }
    }
    run(flow, 20);
    const before = flow.vehicles.map((v) => v.driven);
    run(flow, 5);
    expect(flow.vehicles.map((v) => v.driven)).toEqual(before);
  });

  it('takes a vehicle away with its street, without a jump, and leaves no crossing closed', () => {
    const crossings = new Crossings();
    const flow = open(BLOCK, 14, crossings);
    run(flow, 20.3);
    flow.show([HALL, at('shop', 1, 0), at('shop', 0, 1)], 14);
    const streets = new Streets([HALL, at('shop', 1, 0), at('shop', 0, 1)]);
    const leaving = flow.vehicles.filter((v) => v.leaving);
    expect(leaving.length).toBeGreaterThan(0);
    const places = leaving.map((v) => ({ ...v.at }));
    run(flow, 0.1);
    leaving.forEach((v, i) => expect(v.at).toEqual(places[i]));
    run(flow, 2);
    flow.vehicles.forEach((v) => expect(streets.isLive(v.from, v.to)).toBe(true));
    flow.show([], 14);
    run(flow, 2);
    expect(flow.vehicles).toEqual([]);
    expect(crossings.closed).toBe(0);
  });
});
