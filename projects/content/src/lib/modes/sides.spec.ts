import { arrivalSide, dealSides, sidesBalanced } from './sides';

const LANDLORD = [{ id: 'landlord', count: 1 }, { id: 'peasant', count: 2 }];

describe('lobby sides', () => {
  it('a new member goes to the first side with fewer members than its count', () => {
    expect(arrivalSide(LANDLORD, [])).toBe('landlord');
    expect(arrivalSide(LANDLORD, ['landlord'])).toBe('peasant');
    expect(arrivalSide(LANDLORD, ['peasant', 'peasant'])).toBe('landlord');
  });

  it('goes to the last side when every side is full or over', () => {
    expect(arrivalSide(LANDLORD, ['landlord', 'landlord', 'peasant', 'peasant'])).toBe('peasant');
  });

  it('deals members one after another by the arrival rule', () => {
    expect(dealSides(LANDLORD, 3)).toEqual(['landlord', 'peasant', 'peasant']);
  });

  it('is balanced only when every side has exactly its count and nobody is unsided', () => {
    expect(sidesBalanced(LANDLORD, ['peasant', 'landlord', 'peasant'])).toBe(true);
    expect(sidesBalanced(LANDLORD, ['landlord', 'landlord', 'peasant'])).toBe(false);
    expect(sidesBalanced(LANDLORD, ['landlord', 'peasant', null])).toBe(false);
  });
});
