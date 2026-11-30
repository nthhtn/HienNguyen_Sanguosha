import { readFileSync } from 'fs';
import { join } from 'path';

// jsdom applies no styles, so the rules are pinned by reading them. The action buttons ("End Phase", "Use as ...") sit on a
// busy background: each needs a solid fill to be readable, and every button in a column is the same width and shape.
const read = (path: string) => readFileSync(join(__dirname, path), 'utf8');
const rule = (source: string, selector: string) => new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(source)?.[1] ?? '';

describe('the board action buttons', () => {
  it('on the large and medium board: one 200 px column of equal full-width buttons with a solid fill and the same corners', () => {
    const board = read('game-board/game-board.ts');
    expect(rule(board, '.actions')).toMatch(/\bwidth:\s*200px/);
    const button = rule(board, '.actions ::ng-deep .action-list button');
    expect(button).toMatch(/\bwidth:\s*100%/);
    expect(button).toMatch(/background-color:\s*var\(--mat-sys-surface-container-highest\)/);
    expect(button).toMatch(/border-radius:\s*10px/);
    expect(rule(board, '.actions ::ng-deep .action-list')).toMatch(/flex-direction:\s*column/);
  });

  it('on the phone board: a solid fill on every outlined action button, in both states, not a see-through outline', () => {
    const phone = read('game-board/phone/phone-board.ts');
    const button = rule(phone, '.actions ::ng-deep .mat-mdc-outlined-button');
    expect(button).toMatch(/background-color:\s*#[0-9a-f]{6}\b/i);
    expect(button).toMatch(/border-radius:\s*10px/);
    expect(rule(phone, '.actions ::ng-deep .mat-mdc-outlined-button:disabled')).toMatch(/background-color:\s*#[0-9a-f]{6}\b/i);
  });

  it('on the phone board: a long label wraps to at most two lines, centred, and ends in an ellipsis after that', () => {
    const phone = read('game-board/phone/phone-board.ts');
    const button = rule(phone, '.actions ::ng-deep button');
    expect(button).toMatch(/\bheight:\s*auto/);
    expect(button).toMatch(/min-height:\s*36px/);
    expect(button).not.toMatch(/white-space:\s*nowrap/);
    const label = rule(phone, '.actions ::ng-deep .mdc-button__label');
    expect(label).toMatch(/-webkit-line-clamp:\s*2/);
    expect(label).toMatch(/white-space:\s*normal/);
    expect(label).toMatch(/text-align:\s*center/);
  });

  it('on the phone board: the menu and history buttons beside the status line have the same solid fill and corners', () => {
    const band = read('game-board/phone/phone-centre-band.ts');
    const button = rule(band, '.buttons button');
    expect(button).toMatch(/background-color:\s*#4a4030\b/i);
    expect(button).toMatch(/border-radius:\s*10px/);
    expect(button).not.toMatch(/background:\s*transparent/);
  });
});
