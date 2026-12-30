import { GameResult, Kingdom } from 'engine';
import { FinalSeatView } from 'protocol';
import type { MessageKey } from '../i18n/messages';

// Fixture end-of-game results for the Game Over dev scenarios: one per shape of ending.
const seat = (n: number, kingdom: Kingdom, allegiance: FinalSeatView['allegiance'], main: string | null, deputy: string | null, eliminated: boolean, role: string | null = null): FinalSeatView => ({
  seatId: `seat-${n}`, kingdom, allegiance, mainGeneralId: main, deputyGeneralId: deputy, eliminated, role,
});
const res = (over: Partial<GameResult>): GameResult => ({ endedAt: 1, winningSeatIds: [], losingSeatIds: [], ...over });

export interface GameOverCase { title: MessageKey; seats: FinalSeatView[]; result: GameResult }

export const GAME_OVER_CASES: Record<string, GameOverCase> = {
  'two': {
    title: 'preview.over-two.title',
    seats: [seat(0, 'Wei', 'kingdom', 'cao-cao', 'xiahou-dun', false), seat(1, 'Shu', 'kingdom', 'liu-bei', 'zhang-fei', true)],
    result: res({ winningKingdom: 'Wei', winningSeatIds: ['seat-0'], losingSeatIds: ['seat-1'] }),
  },
  'three': {
    title: 'preview.over-three.title',
    seats: [
      seat(0, 'Wei', 'kingdom', 'cao-cao', 'xiahou-dun', true),
      seat(1, 'Shu', 'kingdom', 'liu-bei', 'zhang-fei', false),
      seat(2, 'Shu', 'kingdom', 'guan-yu', null, false),
      seat(3, 'Wu', 'kingdom', 'sun-quan', 'zhou-yu', true),
    ],
    result: res({ winningKingdom: 'Shu', winningSeatIds: ['seat-1', 'seat-2'], losingSeatIds: ['seat-0', 'seat-3'] }),
  },
  'four': {
    title: 'preview.over-four.title',
    seats: [
      seat(0, 'Wei', 'kingdom', 'cao-cao', 'xiahou-dun', false),
      seat(1, 'Wei', 'kingdom', 'xiahou-dun', 'cao-cao', true),
      seat(2, 'Shu', 'kingdom', 'liu-bei', null, true),
      seat(3, 'Wu', 'kingdom', 'sun-quan', null, true),
      seat(4, 'Qun', 'kingdom', 'lu-bu', null, true),
    ],
    result: res({ winningKingdom: 'Wei', winningSeatIds: ['seat-0', 'seat-1'], losingSeatIds: ['seat-2', 'seat-3', 'seat-4'] }),
  },
  'six': {
    title: 'preview.over-six.title',
    seats: [
      seat(0, 'Wei', 'ambitionist', 'cao-cao', 'xiahou-dun', false),
      seat(1, 'Wei', 'kingdom', 'xiahou-dun', null, true),
      seat(2, 'Shu', 'kingdom', 'liu-bei', 'zhang-fei', true),
      seat(3, 'Wu', 'kingdom', 'sun-quan', 'zhou-yu', true),
      seat(4, 'Qun', 'kingdom', 'lu-bu', 'diao-chan', true),
      seat(5, 'Qun', 'ambitionist', 'zhen-ji', null, true),
    ],
    result: res({ winningSeatIds: ['seat-0'], losingSeatIds: ['seat-1', 'seat-2', 'seat-3', 'seat-4', 'seat-5'] }),
  },
  'ambitionist': {
    title: 'preview.over-ambitionist.title',
    seats: [
      seat(0, 'Wei', 'ambitionist', 'cao-cao', 'xiahou-dun', false),
      seat(1, 'Shu', 'kingdom', 'liu-bei', 'zhang-fei', true),
      seat(2, 'Wu', 'kingdom', 'sun-quan', null, true),
    ],
    result: res({ winningSeatIds: ['seat-0'], losingSeatIds: ['seat-1', 'seat-2'] }),
  },
  // The Lord died: his members who still lived became Ambitionists, one of whom won. The one dead before him lost with the Kingdom.
  'lord-fell': {
    title: 'preview.over-lord-fell.title',
    seats: [
      seat(0, 'Shu', 'ambitionist', 'kingdomWars:guan-yu', 'kingdomWars:zhang-fei', false),
      seat(1, 'Shu', 'kingdom', 'kingdomWars:lord-liu-bei', 'kingdomWars:zhao-yun', true),
      seat(2, 'Shu', 'ambitionist', 'kingdomWars:ma-chao', 'kingdomWars:huang-zhong', true),
      seat(3, 'Shu', 'kingdom', 'kingdomWars:zhuge-liang', 'kingdomWars:pang-tong', true),
      seat(4, 'Wei', 'kingdom', 'kingdomWars:cao-cao', 'kingdomWars:sima-yi', true),
    ],
    result: res({ winningSeatIds: ['seat-0'], losingSeatIds: ['seat-1', 'seat-2', 'seat-3', 'seat-4'] }),
  },
  'lone': {
    title: 'preview.over-lone.title',
    seats: [
      seat(0, 'Wei', null, 'cao-cao', null, true),
      seat(1, 'Shu', null, 'liu-bei', 'zhang-fei', false),
      seat(2, 'Wu', null, null, null, true),
    ],
    result: res({ winningSeatIds: ['seat-1'], losingSeatIds: ['seat-0', 'seat-2'] }),
  },
  'draw': {
    title: 'preview.over-draw.title',
    seats: [
      seat(0, 'Wei', 'kingdom', 'cao-cao', null, true),
      seat(1, 'Shu', 'kingdom', 'liu-bei', null, true),
      seat(2, 'Wu', 'kingdom', 'sun-quan', null, true),
    ],
    result: res({}),
  },
  'hidden': {
    title: 'preview.over-hidden.title',
    seats: [
      seat(0, 'Wei', 'kingdom', null, null, false),
      seat(1, 'Wei', 'kingdom', null, null, true),
      seat(2, 'Shu', 'kingdom', null, null, true),
    ],
    result: res({ winningKingdom: 'Wei', winningSeatIds: ['seat-0', 'seat-1'], losingSeatIds: ['seat-2'] }),
  },
  'identity-lord': {
    title: 'preview.over-identity-lord.title',
    seats: [
      seat(0, 'Qun', null, 'lu-bu', null, true, 'rebel'),
      seat(1, 'Wei', null, 'cao-cao', null, false, 'lord'),
      seat(2, 'Shu', null, 'liu-bei', null, true, 'loyalist'),
      seat(3, 'Wu', null, 'sun-quan', null, true, 'rebel'),
      seat(4, 'Qun', null, 'zhen-ji', null, true, 'traitor'),
    ],
    result: res({
      winningSide: 'lord', winningSeatIds: ['seat-1', 'seat-2'], losingSeatIds: ['seat-0', 'seat-3', 'seat-4'],
      seatRoles: { 'seat-0': 'rebel', 'seat-1': 'lord', 'seat-2': 'loyalist', 'seat-3': 'rebel', 'seat-4': 'traitor' },
    }),
  },
  'identity-rebels': {
    title: 'preview.over-identity-rebels.title',
    seats: [
      seat(0, 'Qun', null, 'lu-bu', null, false, 'rebel'),
      seat(1, 'Wei', null, 'cao-cao', null, true, 'lord'),
      seat(2, 'Shu', null, 'liu-bei', null, true, 'loyalist'),
      seat(3, 'Wu', null, 'sun-quan', null, true, 'rebel'),
      seat(4, 'Qun', null, 'zhen-ji', null, true, 'traitor'),
    ],
    result: res({
      winningSide: 'rebel', winningSeatIds: ['seat-0', 'seat-3'], losingSeatIds: ['seat-1', 'seat-2', 'seat-4'],
      seatRoles: { 'seat-0': 'rebel', 'seat-1': 'lord', 'seat-2': 'loyalist', 'seat-3': 'rebel', 'seat-4': 'traitor' },
    }),
  },
  'identity-traitor': {
    title: 'preview.over-identity-traitor.title',
    seats: [
      seat(0, 'Shu', null, 'liu-bei', null, true, 'loyalist'),
      seat(1, 'Wei', null, 'cao-cao', null, true, 'lord'),
      seat(2, 'Wu', null, 'sun-quan', null, true, 'rebel'),
      seat(3, 'Qun', null, 'lu-bu', null, true, 'rebel'),
      seat(4, 'Qun', null, 'zhen-ji', null, false, 'traitor'),
    ],
    result: res({
      winningSide: 'traitor', winningSeatIds: ['seat-4'], losingSeatIds: ['seat-0', 'seat-1', 'seat-2', 'seat-3'],
      seatRoles: { 'seat-0': 'loyalist', 'seat-1': 'lord', 'seat-2': 'rebel', 'seat-3': 'rebel', 'seat-4': 'traitor' },
    }),
  },
};
