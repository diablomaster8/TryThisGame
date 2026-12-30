import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Minigame results modal accessibility & keyboard ergonomics:
 * 1. ExpeditionScreen wires `dialogFocus` on its results modal, calls `opened()` when
 *    shown and `closed()` when finished, and accepts both `'w'` and `'W'` to jump.
 * 2. RaceScreen only intercepts Space to cheer while `results.hidden` is true, so Space
 *    activates the focused "Back to the Grove" button on the results modal.
 */
const expeditionScreenSrc = readFileSync(
  join(__dirname, '../../src/minigames/expedition/screen.ts'),
  'utf8',
);
const raceScreenSrc = readFileSync(
  join(__dirname, '../../src/minigames/race/screen.ts'),
  'utf8',
);

describe('minigame results modal keyboard & focus ergonomics', () => {
  it('ExpeditionScreen wires dialogFocus and uppercase W jump key', () => {
    expect(expeditionScreenSrc).toContain('dialogFocus(this.results, card, heading)');
    expect(expeditionScreenSrc).toContain('this.resultsFocus.opened()');
    expect(expeditionScreenSrc).toContain('this.resultsFocus.closed()');
    expect(expeditionScreenSrc).toContain("e.key === 'W'");
  });

  it('RaceScreen does not swallow Space when the results modal is visible', () => {
    expect(raceScreenSrc).toContain("if (e.key === ' ' && this.results.hidden)");
  });
});
