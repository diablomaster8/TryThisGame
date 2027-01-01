import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const tacticsScreenSrc = readFileSync(
  join(__dirname, '../../src/ui/tactics-screen.ts'),
  'utf8',
);
const battleScreenSrc = readFileSync(
  join(__dirname, '../../src/ui/battle-screen.ts'),
  'utf8',
);

describe('px3 Pixel Mode Tactics & Battle ergonomics', () => {
  it('TacticsScreen wires dialogFocus, focuses end card button, and guards onKey against controls', () => {
    expect(tacticsScreenSrc).toContain('this.focus = dialogFocus(this.root, this.root, null);');
    expect(tacticsScreenSrc).toContain('this.focus.opened();');
    expect(tacticsScreenSrc).toContain('this.focus.closed();');
    expect(tacticsScreenSrc).toContain(
      "this.end.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });",
    );
    expect(tacticsScreenSrc).toContain('if (isControlTarget(e.target) && e.key !== \'Escape\') return;');
  });

  it('TacticsScreen supports results dismissal, tileCard Escape, and m/f/z/zoom/Space shortcuts', () => {
    expect(tacticsScreenSrc).toContain('if (!this.end.hidden)');
    expect(tacticsScreenSrc).toContain("this.end.querySelector<HTMLButtonElement>('button')?.click();");
    expect(tacticsScreenSrc).toContain('if (!this.tileCard.hidden) this.tileCard.hidden = true;');
    expect(tacticsScreenSrc).toContain("else if (k === 'm')");
    expect(tacticsScreenSrc).toContain("else if (k === 'f')");
    expect(tacticsScreenSrc).toContain("else if (k === 'z') this.act({ k: 'undo' });");
    expect(tacticsScreenSrc).toContain("else if (k === '+' || k === '=') this.view.zoom = 2;");
    expect(tacticsScreenSrc).toContain("else if (k === '-') this.view.zoom = 1;");
    expect(tacticsScreenSrc).toContain("else if (k === 'enter' || k === ' ')");
  });

  it('BattleScreen supports results Enter/Space dismissal, Space/Enter playback skip, and 1-4 move shortcuts', () => {
    expect(battleScreenSrc).toContain('if (!this.results.hidden)');
    expect(battleScreenSrc).toContain(
      "if ((e.key === 'Enter' || e.key === ' ') && !isControlTarget(e.target))",
    );
    expect(battleScreenSrc).toContain(
      "if ((e.key === ' ' || e.key === 'Enter') && this.playback.busy(s.log))",
    );
    expect(battleScreenSrc).toContain(
      "if (e.key >= '1' && e.key <= '4' && (this.view === 'main' || s.atb))",
    );
    expect(battleScreenSrc).toContain(
      "this.sheet.querySelectorAll<HTMLButtonElement>('.bs-grid button')[Number(e.key) - 1]",
    );
  });
});
