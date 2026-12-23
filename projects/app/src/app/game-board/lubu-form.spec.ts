import { LUBU_FLIPPED_MARK } from 'content';
import { LUBU_PORTRAIT_IDS, lubuForm, seatPortraitGeneralId } from './lubu-form';

describe('lubuForm', () => {
  it('reads the form from the flip mark, for Lü Bu alone', () => {
    expect(lubuForm({ role: 'lubu' })).toBe('divine');
    expect(lubuForm({ role: 'lubu', marks: { [LUBU_FLIPPED_MARK]: 0 } })).toBe('divine');
    expect(lubuForm({ role: 'lubu', marks: { [LUBU_FLIPPED_MARK]: 1 } })).toBe('enraged');
    expect(lubuForm({ role: 'vanguard', marks: { [LUBU_FLIPPED_MARK]: 1 } })).toBeNull();
    expect(lubuForm({})).toBeNull();
  });
});

describe('seatPortraitGeneralId', () => {
  it('gives Lü Bu the picture of his form, in Hulao Gate only', () => {
    expect(seatPortraitGeneralId({ role: 'lubu' }, 'lu-bu')).toBe(LUBU_PORTRAIT_IDS.divine);
    expect(seatPortraitGeneralId({ role: 'lubu', marks: { [LUBU_FLIPPED_MARK]: 1 } }, 'lu-bu')).toBe(LUBU_PORTRAIT_IDS.enraged);
    expect(LUBU_PORTRAIT_IDS).toEqual({ divine: 'hulao-lu-bu', enraged: 'hulao-lu-bu-enraged' });
  });

  it('leaves every other seat, and a General not shown yet, on its own General', () => {
    expect(seatPortraitGeneralId({ role: 'vanguard' }, 'lu-bu')).toBe('lu-bu');
    expect(seatPortraitGeneralId({ role: 'vanguard', marks: { [LUBU_FLIPPED_MARK]: 1 } }, 'lu-bu')).toBe('lu-bu');
    expect(seatPortraitGeneralId({}, 'lu-bu')).toBe('lu-bu');
    expect(seatPortraitGeneralId({ role: 'lubu' }, 'hidden')).toBe('hidden');
  });
});
