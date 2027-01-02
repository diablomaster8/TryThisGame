import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const tankScreenSrc = readFileSync(
  join(__dirname, '../../src/minigames/tank/screen.ts'),
  'utf8',
);
const microScreenSrc = readFileSync(
  join(__dirname, '../../src/minigames/micro/micro-screen.ts'),
  'utf8',
);

describe('px4 Pixel Mode Tank & MicroScreen keyboard ergonomics', () => {
  it('TankScreen focuses closeBtn on results, dismisses on Enter/Space, and guards lane keys with isControlTarget', () => {
    expect(tankScreenSrc).toContain("import { isControlTarget } from '../../input/keys';");
    expect(tankScreenSrc).toContain('this.closeBtn.focus({ preventScroll: true });');
    expect(tankScreenSrc).toContain(
      "(e.key === 'Enter' || e.key === ' ') &&",
    );
    expect(tankScreenSrc).toContain('!isControlTarget(e.target)');
    expect(tankScreenSrc).toContain('this.closeResults();');
    expect(tankScreenSrc).toContain("else if (e.key >= '1' && e.key <= '3')");
  });

  it('MicroScreen delegates root keydown with isControlTarget guard and clears keyAction on open/win/finish', () => {
    expect(microScreenSrc).toContain("import { isControlTarget } from '../../input/keys';");
    expect(microScreenSrc).toContain(
      'if (this.root.hidden || !this.keyAction || isControlTarget(e.target)) return;',
    );
    expect(microScreenSrc).toContain('this.keyAction = null;');
    expect(microScreenSrc).toContain("else if (e.key >= '1' && e.key <= '3')");
    expect(microScreenSrc).toContain('guardBtns[idx]!.click();');
    expect(microScreenSrc).toContain('cells[ny * 5 + nx]?.click();');
  });
});
