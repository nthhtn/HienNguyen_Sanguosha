import { LUBU_FLIPPED_MARK } from 'content';
import { lubuForm } from './lubu-form';

describe('lubuForm', () => {
  it('reads the form from the flip mark, for Lü Bu alone', () => {
    expect(lubuForm({ role: 'lubu' })).toBe('divine');
    expect(lubuForm({ role: 'lubu', marks: { [LUBU_FLIPPED_MARK]: 0 } })).toBe('divine');
    expect(lubuForm({ role: 'lubu', marks: { [LUBU_FLIPPED_MARK]: 1 } })).toBe('enraged');
    expect(lubuForm({ role: 'vanguard', marks: { [LUBU_FLIPPED_MARK]: 1 } })).toBeNull();
    expect(lubuForm({})).toBeNull();
  });
});
