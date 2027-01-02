import { Action, ContentRegistry, Seat, SeatGenerals, SkillDefinition, findSkill, generalSlots, slotSkills } from 'engine';
import { gainedByGeneral } from 'content';
import { abilityDisplayName } from '../labels';
import { englishTranslator, Translator } from '../i18n/translator';

type UseSkill = Extract<Action, { kind: 'UseSkillAction' }>;

export interface AvatarSkill {
  slot: 'main' | 'deputy';
  skillId: string;
  // "Kindness", or "Reveal: Kindness" for a hidden General's.
  label: string;
  // The engine's action while it offers the skill; null = the button is disabled.
  action: UseSkill | null;
}

export interface ExtraSkill { slot: 'main' | 'deputy'; skill: SkillDefinition }

// The skills a seat's Generals hold besides their printed ones (not those the player holds): those gained for
// good, and the one it chose from its Forms (Incarnation). The engine decides
// which are in play; the buttons only ever enable on its actions.
export function extraSkillsOf(seat: Pick<Seat, 'gainedSkills' | 'forms'>, registry: ContentRegistry): ExtraSkill[] {
  const gained = (['main', 'deputy'] as const).flatMap((slot) => gainedByGeneral(seat, slot).flatMap((skillId): ExtraSkill[] => {
    const skill = findSkill(registry, skillId);
    return skill ? [{ slot, skill }] : [];
  }));
  const chosen = seat.forms?.chosen;
  const borrowed = chosen ? registry.generals.get(chosen.generalId)?.skills.find((s) => s.id === chosen.skillId) : undefined;
  return [...gained, ...(chosen && borrowed ? [{ slot: seat.forms!.slot, skill: borrowed }] : [])];
}

// One button per active skill of the viewer's own Generals, Lord skills left
// out (they are never in play). Each is enabled exactly when the engine lists
// its UseSkillAction: the UI never decides whether a skill may be used. A formation
// skill's button is its call, there only while the engine offers it.
export function avatarSkills(generals: SeatGenerals | null, registry: ContentRegistry, legal: readonly Action[], extra: readonly ExtraSkill[] = [], tr: Translator = englishTranslator, viewerSeatId?: string): AvatarSkill[] {
  if (!generals) return [];
  // A Lord skill the viewer uses for the Lord (Amber Sky, Takeover): the engine offers it with the Lord as owner.
  const forLord = legal.flatMap((a): AvatarSkill[] =>
    viewerSeatId !== undefined && a.kind === 'UseSkillAction' && a.seatId === viewerSeatId && a.owner.kind === 'general' && a.owner.seatId !== viewerSeatId
      ? [{ slot: a.owner.slot, skillId: a.owner.skillId, label: abilityDisplayName(a.owner.skillId, tr), action: a }]
      : []
  );
  return [...ownSkills(generals, registry, legal, extra, tr), ...forLord];
}

function ownSkills(generals: SeatGenerals, registry: ContentRegistry, legal: readonly Action[], extra: readonly ExtraSkill[], tr: Translator): AvatarSkill[] {
  return generalSlots(generals).flatMap((slot) => {
    const general = generals[slot]!;
    const skills = [...slotSkills(registry.generals.get(general.generalDefinitionId), slot), ...extra.filter((e) => e.slot === slot).map((e) => e.skill)];
    return skills
      .filter((skill) => skill.active && !skill.lord)
      .flatMap((skill): AvatarSkill[] => {
        const action =
          legal.find((a): a is UseSkill => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.slot === slot && a.owner.skillId === skill.id) ?? null;
        // A formation call has no button, not even a disabled one, while the engine does not offer it.
        if (skill.formation && !action) return [];
        const name = abilityDisplayName(skill.id, tr);
        const label = skill.formation ? tr('avatar.formationCall', { name }) : general.revealed ? name : tr('avatar.revealSkill', { name });
        return [{ slot, skillId: skill.id, label, action }];
      });
  });
}
