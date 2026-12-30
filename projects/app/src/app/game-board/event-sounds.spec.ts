import { CardInstance, ContentRegistry, EngineEvent, GameState } from 'engine';
import { deathSoundsFor, soundsFor, voicesFor } from './event-sounds';

const moved = (definitionId: string, toZoneId: string): EngineEvent => ({
  kind: 'CardMovedEvent',
  cardInstanceId: 'c1',
  fromZoneId: 'seat-0:hand',
  toZoneId,
  card: { instanceId: 'c1', definitionId, suit: 'spade', rank: 1 } as CardInstance,
});

describe('soundsFor', () => {
  it.each([
    ['crossbow', 'weapon'],
    ['silver-lion', 'armor'],
    ['red-hare', 'mount'],
    ['di-lu', 'mount'],
  ])('equipping %s sounds as %s', (id, sound) => {
    expect(soundsFor([moved(id, 'seat-0:equip')])).toEqual([sound]);
  });

  it('is silent for a card moving anywhere but into an equip zone', () => {
    expect(soundsFor([moved('crossbow', 'discard'), moved('crossbow', 'seat-0:hand')])).toEqual([]);
  });

  it('sounds the chain once when seats turn chained, and nothing when one turns unchained', () => {
    const toggled = (seatId: string, chained: boolean): EngineEvent => ({ kind: 'ChainToggledEvent', seatId, chained });
    expect(soundsFor([toggled('a', true)])).toEqual(['chained']);
    expect(soundsFor([toggled('a', true), toggled('b', true)])).toEqual(['chained']);
    expect(soundsFor([toggled('a', false)])).toEqual([]);
  });

  it('injures on damage and on plain HP loss, and heals on recovery', () => {
    expect(soundsFor([{ kind: 'DamageDealtEvent', damage: {} } as never, { kind: 'HpLostEvent', seatId: 's', amount: 1 }])).toEqual(['injure']);
    expect(soundsFor([{ kind: 'HealEvent', target: { kind: 'seat', seatId: 's' }, amount: 1 }])).toEqual(['heal']);
  });

  it('sounds a hard hit for 2 or more damage at once, in place of the plain injure', () => {
    const dmg = (amount: number) => ({ kind: 'DamageDealtEvent', damage: { amount } }) as never;
    expect(soundsFor([dmg(2)])).toEqual(['injure-hard']);
    expect(soundsFor([dmg(3), { kind: 'HpLostEvent', seatId: 's', amount: 1 }])).toEqual(['injure-hard', 'injure']);
    expect(soundsFor([dmg(1)])).toEqual(['injure']);
  });

  it('sounds fire and thunder damage as element, even for 2 or more', () => {
    const dmg = (nature: string, amount: number) => ({ kind: 'DamageDealtEvent', damage: { amount, nature } }) as never;
    expect(soundsFor([dmg('fire', 1)])).toEqual(['injure-element']);
    expect(soundsFor([dmg('thunder', 2)])).toEqual(['injure-element']);
    expect(soundsFor([dmg('normal', 2)])).toEqual(['injure-hard']);
  });

  it('does not sound a hit passed along a chain again, it sounded with the first', () => {
    const hit = (chained?: true) => ({ kind: 'DamageDealtEvent', damage: { amount: 1, nature: 'fire', ...(chained ? { chained } : {}) } }) as never;
    expect(soundsFor([hit(true)])).toEqual([]);
    expect(soundsFor([hit(), hit(true)])).toEqual(['injure-element']);
  });

  it('makes each sound once per stretch of log', () => {
    expect(soundsFor([moved('crossbow', 'seat-0:equip'), moved('axe', 'seat-1:equip')])).toEqual(['weapon']);
  });
});

describe('voicesFor', () => {
  const registry = { generals: new Map([['m', { gender: 'male' }], ['f', { gender: 'female' }]]) } as unknown as ContentRegistry;
  const seat = (id: string, main: string, revealed: boolean) => ({
    id,
    generals: { main: { generalDefinitionId: main, revealed }, deputy: { generalDefinitionId: 'm', revealed: false } },
  });
  const state = { seats: [seat('s0', 'm', true), seat('s1', 'f', true), seat('s2', 'f', false)] } as unknown as GameState;
  const played = (seatId: string, as: string): EngineEvent => ({ kind: 'CardPlayedEvent', seatId, card: { as, physical: [] }, targets: [] }) as never;

  it('voices a Slash, a Dodge and a dying seat by the seat’s gender', () => {
    expect(voicesFor([played('s0', 'sha'), played('s1', 'shan'), { kind: 'SeatDyingEvent', seatId: 's1' }], state, registry)).toEqual([
      { gender: 'male', voice: 'slash' },
      { gender: 'female', voice: 'dodge' },
      { gender: 'female', voice: 'sos' },
    ]);
  });

  it('is silent for other cards, and uses the male voice for a seat with both Generals face down', () => {
    expect(voicesFor([played('s0', 'peach')], state, registry)).toEqual([]);
    expect(voicesFor([played('s2', 'sha')], state, registry)).toEqual([{ gender: 'male', voice: 'slash' }]);
  });

  it('voices the viewer’s own seat by its face-down Main General, but other seats stay male', () => {
    expect(voicesFor([played('s2', 'sha')], state, registry, 's2')).toEqual([{ gender: 'female', voice: 'slash' }]);
    expect(voicesFor([played('s2', 'sha')], state, registry, 's0')).toEqual([{ gender: 'male', voice: 'slash' }]);
    expect(voicesFor([played('s1', 'sha')], state, registry, 's1')).toEqual([{ gender: 'female', voice: 'slash' }]);
  });

  it.each(['break', 'chains', 'blaze', 'hail-of-arrows', 'barbarians', 'steal', 'wuxie', 'wuxie-guo', 'starvation', 'coerce', 'wine', 'harvest', 'draw-two', 'peach-garden', 'capture', 'lightning', 'duel', 'amass', 'ascertain', 'ally-far-attack-near'])('voices %s, played, as its own line', (as) => {
    const event = { kind: 'CardPlayedEvent', seatId: 's1', card: { as, physical: [] }, targets: [{ kind: 'seat', seatId: 's0' }] } as never;
    expect(voicesFor([event], state, registry)).toEqual([{ gender: 'female', voice: as === 'wuxie-guo' ? 'wuxie' : as }]);
  });

  it('keeps a Chains Recast silent', () => {
    const recast = { kind: 'CardPlayedEvent', seatId: 's1', card: { as: 'chains', physical: [] }, targets: [] } as never;
    expect(voicesFor([recast], state, registry)).toEqual([]);
  });

  it('voices a Fire Attack or a Lightning Attack, played as a Slash, as a slash', () => {
    const fire = { kind: 'CardPlayedEvent', seatId: 's0', card: { as: 'sha', nature: 'fire', physical: [{ instanceId: 'f', definitionId: 'fire-attack', suit: 'heart', rank: 4 }] }, targets: [] } as never;
    expect(voicesFor([fire], state, registry)).toEqual([{ gender: 'male', voice: 'slash' }]);
  });

  it('says each line once per gender', () => {
    expect(voicesFor([played('s0', 'sha'), played('s0', 'sha')], state, registry)).toEqual([{ gender: 'male', voice: 'slash' }]);
  });
});

describe('deathSoundsFor', () => {
  const main = (generalDefinitionId: string) => ({ main: { generalDefinitionId, revealed: true }, deputy: { generalDefinitionId: 'x', revealed: false } });
  const state = {
    seats: [
      { id: 's0', kingdom: 'Wei', generals: main('cao-cao') },
      { id: 's1', kingdom: 'Qun', generals: main('zuo-ci') },
      { id: 's2', kingdom: 'Wei', generals: main('cao-cao') },
      { id: 's3', kingdom: 'hidden', generals: main('zuo-ci') },
      { id: 's4', kingdom: 'Wu', generals: main('da-qiao') },
    ],
  } as unknown as GameState;
  const out = (seatId: string): EngineEvent => ({ kind: 'SeatEliminatedEvent', seatId });

  it('cries with the Main General’s own voice, once per General', () => {
    expect(deathSoundsFor([out('s0'), out('s4'), out('s2')], state)).toEqual([{ url: '/audio/death/generals/wei/caocao.ogg' }, { url: '/audio/death/generals/wu/daqiao.ogg' }]);
  });

  it('cries with the voice of a pack General, with or without a picture, and of Xu Sheng in either deck', () => {
    const cry = (generalDefinitionId: string) => deathSoundsFor([out('s0')], { seats: [{ id: 's0', kingdom: 'Wei', generals: main(generalDefinitionId) }] } as unknown as GameState);
    expect(cry('kingdomWars:cao-hong')).toEqual([{ url: '/audio/death/generals/wei/caohong.ogg' }]);
    expect(cry('kingdomWars:jiang-qin')).toEqual([{ url: '/audio/death/generals/wu/jiangqin.ogg' }]);
    expect(cry('kingdomWars:empress-he')).toEqual([{ url: '/audio/death/generals/qun/hetaihou.ogg' }]);
    expect(cry('kingdomWars:xu-sheng')).toEqual([{ url: '/audio/death/generals/wu/xusheng.ogg' }]);
    expect(cry('xu-sheng')).toEqual([{ url: '/audio/death/generals/wu/xusheng.ogg' }]);
  });

  it('falls back to the kingdom’s cry for a General with no recording', () => {
    expect(deathSoundsFor([out('s1')], state)).toEqual([{ effect: 'death-qun' }]);
  });

  it('is silent for a dying seat, and for an unrevealed kingdom', () => {
    expect(deathSoundsFor([{ kind: 'SeatDyingEvent', seatId: 's0' }, out('s3')], state)).toEqual([]);
  });
});
