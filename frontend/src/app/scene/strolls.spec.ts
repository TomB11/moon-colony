import { beforeEach, describe, expect, it } from 'vitest';
import { seeded } from './seeded';
import { Corner, Crossings, Standing, Streets } from './streets';
import { Strolls } from './strolls';

const at = (type: string, row: number, col: number): Standing => ({ type, row, col });
const HALL = at('city_hall', 0, 0);
const TOWN = [
  HALL,
  at('housing_module', 0, 1),
  at('housing_module', 1, 0),
  at('shop', -1, 0),
  at('regolith_mine', 0, -1),
  at('small_office', 1, 1),
];

describe('Strolls', () => {
  let crossings: Crossings;
  let strolls: Strolls;
  beforeEach(() => {
    crossings = new Crossings();
    strolls = new Strolls(crossings, seeded(5));
  });
  const run = (seconds: number, check: () => void = () => {}) => {
    for (let t = 0; t < seconds * 20; t++) {
      strolls.update(0.05);
      check();
    }
  };

  it('shows as many people as the colony has, up to the limit', () => {
    strolls.show(7, TOWN, 60);
    expect(strolls.people.length).toBe(7);
    strolls.show(200, TOWN, 60);
    expect(strolls.people.length).toBe(60);
    strolls.show(3, TOWN, 60);
    expect(strolls.people.length).toBe(3);
  });

  it('takes people from homes to services or work and back', () => {
    strolls.show(10, TOWN, 60);
    const visits = strolls.people.map((): string[] => []);
    run(240, () =>
      strolls.people.forEach((p, i) => {
        if (p.visiting && visits[i].at(-1) !== p.visiting) {
          visits[i].push(p.visiting);
        }
      }),
    );
    for (const places of visits) {
      expect(places.length).toBeGreaterThan(2);
      places.slice(1).forEach((place, i) => expect([place, places[i]]).toContain('housing_module'));
    }
    expect(new Set(visits.flat()).size).toBeGreaterThan(3);
  });

  it('lets people stand at a door for a while', () => {
    strolls.show(1, TOWN, 60);
    const [person] = strolls.people;
    let waits = 0;
    let moved = 0;
    run(120, () => {
      if (person.visiting) {
        waits += 1;
        moved += Math.hypot(person.at.x - last.x, person.at.z - last.z);
      }
      last = { ...person.at };
    });
    expect(waits).toBeGreaterThan(20);
    expect(moved).toBeLessThan(0.1);
  });
  let last = { x: 0, z: 0 };

  it('keeps people near City Hall while there is no home', () => {
    strolls.show(6, [HALL, at('solar_plant', 0, 1), at('water_pump', 0, 2)], 60);
    run(60, () => {
      for (const { at } of strolls.people) {
        expect(Math.max(Math.abs(at.x), Math.abs(at.z))).toBeLessThan(1.25);
      }
    });
  });

  it('moves everybody smoothly, on the pavements and only along live streets', () => {
    strolls.show(20, TOWN, 60);
    const streets = new Streets(TOWN);
    let before = strolls.people.map((p) => ({ ...p.at }));
    run(90, () => {
      strolls.people.forEach((p, i) => {
        expect(Math.hypot(p.at.x - before[i].x, p.at.z - before[i].z)).toBeLessThan(0.05);
        expect(streets.isLive(p.from, p.to)).toBe(true);
      });
      before = strolls.people.map((p) => ({ ...p.at }));
    });
  });

  it('lets a vehicle leave the crossing first', () => {
    strolls.show(20, TOWN, 60);
    const all: Corner[] = [-3, -1, 1, 3].flatMap((x) => [-3, -1, 1, 3].map((z): Corner => [x, z]));
    run(10);
    all.forEach((corner) => crossings.close(corner));
    run(30);
    const before = strolls.people.filter((p) => !p.visiting).map((p) => ({ ...p.at }));
    run(1);
    const standing = strolls.people.filter((p) => before.some((b) => b.x === p.at.x && b.z === p.at.z));
    expect(standing.length).toBeGreaterThan(before.length / 2);
    all.forEach((corner) => crossings.open(corner));
    const walked = strolls.people.map((p) => p.walked);
    run(60);
    strolls.people.forEach((p, i) => expect(p.walked).toBeGreaterThan(walked[i] + 1));
  });

  it('fades people out with their street and lets them come back elsewhere', () => {
    strolls.show(20, TOWN, 60);
    run(20);
    const less = TOWN.slice(0, 3);
    strolls.show(20, less, 60);
    const streets = new Streets(less);
    let before = strolls.people.map((p) => ({ ...p.at, size: p.size }));
    run(3, () => {
      strolls.people.forEach((p, i) => {
        const jump = Math.hypot(p.at.x - before[i].x, p.at.z - before[i].z);
        expect(jump < 0.05 || before[i].size < 0.1, `jump of ${jump}`).toBe(true);
      });
      before = strolls.people.map((p) => ({ ...p.at, size: p.size }));
    });
    strolls.people.forEach((p) => expect(streets.isLive(p.from, p.to)).toBe(true));
    expect(strolls.people.length).toBe(20);
    strolls.show(20, [], 60);
    expect(strolls.people).toEqual([]);
  });

  it('leaves every crossing free after people are gone', () => {
    strolls.show(30, TOWN, 60);
    run(20.3);
    strolls.show(0, TOWN, 60);
    for (const x of [-3, -1, 1, 3]) {
      for (const z of [-3, -1, 1, 3]) {
        expect(crossings.isFree([x, z])).toBe(true);
      }
    }
  });
});
