import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXPEDITION } from '../../src/config/tuning';
import {
  createRun,
  EXPEDITION_COYOTE_MS,
  jumpPressed,
  stepRun,
} from '../../src/minigames/expedition/run';

const expeditionScreenSrc = readFileSync(
  join(__dirname, '../../src/minigames/expedition/screen.ts'),
  'utf8',
);
const raceScreenSrc = readFileSync(
  join(__dirname, '../../src/minigames/race/screen.ts'),
  'utf8',
);
const dialogueSrc = readFileSync(join(__dirname, '../../src/ui/dialogue.ts'), 'utf8');
const statsSheetSrc = readFileSync(join(__dirname, '../../src/ui/stats-sheet.ts'), 'utf8');

describe('px2 Pixel Mode gameplay & UI ergonomics', () => {
  it('Expedition run supports coyote time for near-ground taps without allowing mid-air double-jumps', () => {
    const run = createRun(12345);
    expect(run.coyoteMs).toBe(EXPEDITION_COYOTE_MS);

    // Stepping on ground keeps coyoteMs replenished.
    stepRun(run, 25);
    expect(run.coyoteMs).toBe(EXPEDITION_COYOTE_MS);

    // Simulate being just above ground (airborne, falling/flat vy >= 0) within coyote window.
    run.onGround = false;
    run.runnerY = EXPEDITION.groundY - 10;
    run.runnerVy = 0;
    stepRun(run, 25);
    expect(run.coyoteMs).toBe(EXPEDITION_COYOTE_MS - 25);
    jumpPressed(run);
    expect(run.runnerVy).toBe(-EXPEDITION.jumpVelocity);
    expect(run.coyoteMs).toBe(0);

    // While rising (runnerVy < 0), coyote time must not trigger another jump.
    run.coyoteMs = EXPEDITION_COYOTE_MS;
    jumpPressed(run);
    expect(run.jumpBufferMs).toBe(EXPEDITION.jumpBufferMs);

    // Once coyoteMs expires, a press buffers instead of jumping immediately.
    const expired = createRun(12345);
    expired.onGround = false;
    expired.runnerY = EXPEDITION.groundY - 20;
    expired.runnerVy = 0;
    stepRun(expired, EXPEDITION_COYOTE_MS + 5);
    expect(expired.coyoteMs).toBe(0);
    jumpPressed(expired);
    expect(expired.runnerVy).toBeGreaterThan(0);
    expect(expired.jumpBufferMs).toBe(EXPEDITION.jumpBufferMs);
  });

  it('ExpeditionScreen and RaceScreen dismiss results on Enter/Space and RaceScreen pulses cheer feedback', () => {
    expect(expeditionScreenSrc).toContain(
      "if (!this.results.hidden && (e.key === 'Enter' || e.key === ' '))",
    );
    expect(expeditionScreenSrc).toContain('this.finish();');

    expect(raceScreenSrc).toContain('if (!this.results.hidden)');
    expect(raceScreenSrc).toContain("e.key === 'Enter' || e.key === ' '");
    expect(raceScreenSrc).toContain("this.cheerBtn.classList.remove('cheer-pop');");
    expect(raceScreenSrc).toContain("this.cheerBtn.classList.add('cheer-pop');");
    expect(raceScreenSrc).toContain('this.cheerBtn.dataset.cooling = String(cooling);');
  });

  it('Dialogue supports 1-9 choice shortcuts, ArrowUp/ArrowDown focus cycling, and ArrowRight/ArrowDown advance', () => {
    expect(dialogueSrc).toContain('if (this.choices.childElementCount > 0)');
    expect(dialogueSrc).toContain("if (e.key >= '1' && e.key <= '9' && !isControlTarget(e.target))");
    expect(dialogueSrc).toContain("if (e.key === 'ArrowDown' || e.key === 'ArrowUp')");
    expect(dialogueSrc).toContain(
      "if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight' || e.key === 'ArrowDown')",
    );
  });

  it('StatsSheet hides shakeBtn when an egg is ready to hatch and pulses egg-shaken on shake increments', () => {
    expect(statsSheetSrc).toContain('this.shakeBtn.hidden = !isEgg || n.hatchRemainingMs <= 0;');
    expect(statsSheetSrc).toContain("this.eggRing.classList.remove('egg-shaken');");
    expect(statsSheetSrc).toContain("this.eggRing.classList.add('egg-shaken');");
  });
});
