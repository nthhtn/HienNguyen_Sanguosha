import { buildContentRegistry, identityMode } from 'content';
import { describeSkillPass } from './identitySkillPass';
import type { WantedGeneral } from './identitySkillPass';

const ctx = { registry: buildContentRegistry(), mode: identityMode };

const GENERALS: WantedGeneral[] = [
  { name: 'God Zhao Yun', id: 'god-zhao-yun', does: 'answers with Soul of the Dragon', wanted: ['soul-of-the-dragon'] },
  { name: 'God Cao Cao', id: 'god-cao-cao', does: 'takes cards with Tribute and turns over', wanted: ['tribute'] },
  { name: 'God Lu Meng', id: 'god-lu-meng', does: 'studies and strikes at the heart', wanted: ['study', 'strike-at-the-heart'] },
  { name: 'God Zhou Yu', id: 'god-zhou-yu', does: 'plays Searing Flame', wanted: ['searing-flame'] },
  { name: 'God Zhuge Liang', id: 'god-zhuge-liang', does: 'files his Stars', wanted: ['seven-stars'] },
  { name: 'God Guan Yu', id: 'god-guan-yu', does: 'plays hearts as Sha and marks his attackers', wanted: ['war-god'] },
  { name: 'God Lu Bu', id: 'god-lu-bu', does: 'gathers Rage Tokens', wanted: [{ name: 'rage', seen: (_state, seat, fired) => (seat.marks?.['rage'] ?? 0) > 0 || fired.has('no-planning') }] },
  { name: 'God Sima Yi', id: 'god-sima-yi', does: 'endures', wanted: [{ name: 'endurance', seen: (_state, seat) => (seat.marks?.['endurance'] ?? 0) > 0 || !!seat.marks?.['awakened:promotion'] }] },
];

describe('simulated Identity games with the God Generals', () => {
  describeSkillPass(ctx, 'god', GENERALS);
});
