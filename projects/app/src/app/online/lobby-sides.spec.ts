import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MODE_REGISTRATIONS, type ModeSide } from 'content';
import { en } from '../i18n/en';
import { vi } from '../i18n/vi';
import type { RoomMemberView } from 'protocol';
import { LobbySides, sidesNeededParams } from './lobby-sides';
import { LANDLORD_LOBBY } from './testing';

const SIDES: ModeSide[] = [
  { id: 'landlord', count: 1 },
  { id: 'peasant', count: 2 },
];

@Component({
  imports: [LobbySides],
  template: `
    <ng-template #row let-member><span class="name">{{ member.name }}</span></ng-template>
    <app-lobby-sides [sides]="sides" [members]="members()" [row]="row" [canMove]="canMove" [disabled]="disabled()" (move)="moves.push($event)" />
  `,
})
class Host {
  readonly sides = SIDES;
  readonly members = signal<RoomMemberView[]>(LANDLORD_LOBBY.members);
  readonly disabled = signal(false);
  readonly canMove = (member: RoomMemberView) => member.playerId !== 'p-bo';
  readonly moves: { playerId: string; side: string }[] = [];
}

describe('LobbySides', () => {
  function render() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const columns = [...el.querySelectorAll('.side-column')] as HTMLElement[];
    const row = (name: string) => [...el.querySelectorAll('li.member')].find((li) => li.querySelector('.name')?.textContent?.trim() === name) as HTMLElement;
    return { fixture, el, columns, row };
  }

  it('heads each column with its side and count, and lists its members with the given row', () => {
    const { columns } = render();
    expect(columns.map((c) => c.querySelector('h4')?.textContent?.replace(/\s+/g, ' ').trim())).toEqual(['Landlord 1/1', 'Peasants 2/2']);
    expect(columns.map((c) => [...c.querySelectorAll('.name')].map((n) => n.textContent?.trim()))).toEqual([['Ann'], ['Bo', 'Bot 1']]);
  });

  it('offers a Move to each other side only on the rows it may move, and emits the move', () => {
    const { fixture, row } = render();
    expect(row('Bo').querySelector('button.move')).toBeNull();
    const move = row('Ann').querySelector('button.move') as HTMLButtonElement;
    expect(move.textContent?.trim()).toBe('Move to Peasants');
    move.click();
    (row('Bot 1').querySelector('button.move') as HTMLButtonElement).click();
    expect(fixture.componentInstance.moves).toEqual([
      { playerId: 'p-ann', side: 'peasant' },
      { playerId: 'p-bot', side: 'landlord' },
    ]);
  });

  it('disables the Move buttons when asked', () => {
    const { fixture, row } = render();
    fixture.componentInstance.disabled.set(true);
    fixture.detectChanges();
    expect((row('Ann').querySelector('button.move') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('sides of every registered mode', () => {
  const ids = Object.values(MODE_REGISTRATIONS).flatMap((m) => (m.sides?.list ?? []).map((side) => side.id));

  it('have a name and a Move button label in both catalogs', () => {
    expect(ids.length).toBeGreaterThan(0);
    for (const [name, catalog] of [['en', en], ['vi', vi]] as const) {
      for (const id of ids) {
        expect([name, id, `lobby.side.${id}` in catalog]).toEqual([name, id, true]);
        expect([name, id, `lobby.moveTo.${id}` in catalog]).toEqual([name, id, true]);
      }
    }
  });

  it('feed the sides-needed hint of Landlord as before', () => {
    const t = (key: string) => (en as Record<string, string>)[key];
    const params = sidesNeededParams(SIDES, t as never);
    expect(params).toEqual({ side1: 'Landlord', count1: 1, side2: 'Peasants', count2: 2 });
  });
});
