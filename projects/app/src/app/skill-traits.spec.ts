import { TestBed } from '@angular/core/testing';
import type { SkillTrait } from 'content';
import { SkillTraits } from './skill-traits';

function badges(traits: SkillTrait[]): string[] {
  const fixture = TestBed.createComponent(SkillTraits);
  fixture.componentRef.setInput('traits', traits);
  fixture.detectChanges();
  return [...(fixture.nativeElement as HTMLElement).querySelectorAll('.trait')].map((e) => e.textContent!.trim());
}

describe('SkillTraits', () => {
  it('names the slot a skill is tied to, and a formation skill', () => {
    expect(badges(['mainOnly'])).toEqual(['Main-Only']);
    expect(badges(['deputyOnly', 'formation'])).toEqual(['Deputy-Only', 'Formation Skill']);
  });

  it('names the Lord’s own skill', () => {
    expect(badges(['lordSkill', 'locked'])).toEqual(['Lord Skill', 'Locked']);
  });
});
