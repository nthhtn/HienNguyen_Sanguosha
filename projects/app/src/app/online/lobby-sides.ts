import { NgTemplateOutlet } from '@angular/common';
import { Component, input, output, type TemplateRef } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import type { ModeSide } from 'content';
import type { RoomMemberView } from 'protocol';
import type { MessageKey } from '../i18n/messages';
import { TPipe } from '../i18n/t.pipe';
import type { Translator } from '../i18n/translator';

// The params of the lobby.sidesNeeded hint, from the mode's sides in order: each side's translated name and count.
export function sidesNeededParams(sides: readonly ModeSide[], t: Translator): Record<string, string | number> {
  const params: Record<string, string | number> = {};
  sides.forEach((side, i) => {
    params[`side${i + 1}`] = t(`lobby.side.${side.id}` as MessageKey);
    params[`count${i + 1}`] = side.count;
  });
  return params;
}

// The lobby's members in one column per side of the mode, with a Move button for each member the viewer may move.
// The row itself (icon, name, badges, host buttons) is the lobby's own template, so both lists show members alike.
@Component({
  selector: 'app-lobby-sides',
  imports: [NgTemplateOutlet, MatButtonModule, TPipe],
  // The lobby's row styles (.member, .badge, .name), shared with the flat list.
  styleUrl: './online-page.css',
  template: `
    <div class="side-columns">
      @for (side of sides(); track side.id) {
        <section class="side-column">
          <h4>{{ sideKey(side.id) | t }} {{ membersOf(side.id).length }}/{{ side.count }}</h4>
          <ul class="side-members">
            @for (member of membersOf(side.id); track member.playerId) {
              <li class="member" [class.away]="member.kind === 'human' && !member.connected">
                <ng-container [ngTemplateOutlet]="row()" [ngTemplateOutletContext]="{ $implicit: member }" />
                @if (canMove()(member)) {
                  @for (other of sides(); track other.id) {
                    @if (other.id !== side.id) {
                      <button mat-button type="button" class="move" [disabled]="disabled()" (click)="move.emit({ playerId: member.playerId, side: other.id })">{{ moveKey(other.id) | t }}</button>
                    }
                  }
                }
              </li>
            }
          </ul>
        </section>
      }
    </div>
  `,
  styles: `
    .side-columns {
      display: flex;
      gap: 16px;
    }
    .side-column {
      flex: 1 1 0;
      min-width: 0;
    }
    .side-column h4 {
      margin: 0 0 4px;
    }
    .side-members {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    @media (max-width: 599.98px) {
      .side-columns {
        flex-direction: column;
      }
    }
  `,
})
export class LobbySides {
  readonly sides = input.required<readonly ModeSide[]>();
  readonly members = input.required<readonly RoomMemberView[]>();
  // The lobby's row content for one member.
  readonly row = input.required<TemplateRef<{ $implicit: RoomMemberView }>>();
  // Whether the viewer may move this member, as the lobby service says.
  readonly canMove = input.required<(member: RoomMemberView) => boolean>();
  readonly disabled = input(false);
  readonly move = output<{ playerId: string; side: string }>();

  protected membersOf(sideId: string): RoomMemberView[] {
    return this.members().filter((m) => m.side === sideId);
  }

  // Side labels are looked up by id, so a new mode only adds its keys.
  protected sideKey(sideId: string): MessageKey {
    return `lobby.side.${sideId}` as MessageKey;
  }

  protected moveKey(sideId: string): MessageKey {
    return `lobby.moveTo.${sideId}` as MessageKey;
  }
}
