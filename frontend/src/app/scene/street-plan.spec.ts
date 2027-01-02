import { describe, expect, it } from 'vitest';
import { streetPlan } from './street-plan';

const HALL = { type: 'city_hall', row: 0, col: 0 };

describe('streetPlan', () => {
  it('dresses the four streets and corners around a building and nothing else', () => {
    const plan = streetPlan([HALL], 5);
    expect(plan.streets.length).toBe(4);
    expect(plan.corners.length).toBe(4);
    expect(plan.rims).toEqual([]);
    expect(plan.yards).toEqual([{ style: 'town', row: 0, col: 0 }]);
  });

  it('lays a street that two buildings share only once', () => {
    expect(streetPlan([HALL, { type: 'park', row: 0, col: 1 }], 5).streets.length).toBe(7);
  });

  it('finishes the streets at the edge, where no plot brings the other half', () => {
    const corner = { type: 'shop', row: 2, col: 2 };
    expect(streetPlan([corner], 5).rims.length).toBe(2);
    expect(streetPlan([corner], 7).rims.length).toBe(0);
  });

  it('dresses mines, offices and works in their own way', () => {
    const style = (type: string) => streetPlan([{ type, row: 1, col: 1 }], 5).yards[0].style;
    expect(['regolith_mine', 'office_tower', 'solar_plant', 'housing_module'].map(style)).toEqual([
      'mine',
      'office',
      'works',
      'town',
    ]);
  });

  it('takes everything away with the last building', () => {
    expect(streetPlan([], 5)).toEqual({ streets: [], rims: [], corners: [], yards: [] });
  });
});
