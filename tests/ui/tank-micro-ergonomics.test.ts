import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SIM, TANK } from '../../src/config/tuning';
import { createTank, steer, stepTank } from '../../src/sim/tank';

const tankScreenSrc = readFileSync(
  join(__dirname, '../../src/minigames/tank/screen.ts'),
  'utf8',
);
const microScreenSrc = readFileSync(
  join(__dirname, '../../src/minigames/micro/micro-screen.ts'),
  'utf8',
);

describe('TankScreen & MicroScreen ergonomics and a11y', () => {
  it('TankScreen wires dialogFocus on its results modal and cleans up on dispose', () => {
    expect(tankScreenSrc).toContain('dialogFocus(this.results, card, heading, () => this.closeResults())');
    expect(tankScreenSrc).toContain('this.resultsFocus.opened()');
    expect(tankScreenSrc).toContain('this.resultsFocus.closed()');
    expect(tankScreenSrc).toContain('this.abort.abort()');
  });

  it('TankScreen guards steering behind results.hidden, supports W/S, and prevents arrow scroll', () => {
    expect(tankScreenSrc).toContain('if (!this.state || this.state.finished || !this.results.hidden) return;');
    expect(tankScreenSrc).toContain('if (!this.results.hidden)');
    expect(tankScreenSrc).toContain('if (e.repeat || isControlTarget(e.target)) return;');
    expect(tankScreenSrc).toContain("e.key === 'W'");
    expect(tankScreenSrc).toContain("e.key === 'S'");
    expect(tankScreenSrc).toContain('e.preventDefault()');
    expect(tankScreenSrc).toContain('minigameFrameMs(rawMs)');
    expect(tankScreenSrc).toContain('stepTank(s, SIM.stepMs)');
  });

  it('MicroScreen resets stage handlers on open, focuses finish button, and supports catch keyboard steering', () => {
    expect(microScreenSrc).toContain('this.stage.onkeydown = null;');
    expect(microScreenSrc).toContain("this.stage.removeAttribute('tabindex');");
    expect(microScreenSrc).toContain('doneBtn.focus({ preventScroll: true })');
    expect(microScreenSrc).toContain("if (k === 'arrowleft' || k === 'a')");
    expect(microScreenSrc).toContain("else if (k === 'arrowright' || k === 'd')");
  });

  it('tank sim is deterministic and clamps lane steering cleanly', () => {
    const a = createTank(4242);
    const b = createTank(4242);
    expect(a.lane).toBe(1);
    steer(a, -1);
    expect(a.lane).toBe(0);
    steer(a, -1);
    expect(a.lane).toBe(0);
    steer(a, 1);
    steer(a, 1);
    expect(a.lane).toBe(TANK.lanes - 1);
    steer(a, 1);
    expect(a.lane).toBe(TANK.lanes - 1);

    steer(b, -1);
    steer(b, 1);
    steer(b, 1);
    for (let i = 0; i < 60; i++) {
      stepTank(a, SIM.stepMs);
      stepTank(b, SIM.stepMs);
    }
    expect(a.distance).toBe(b.distance);
    expect(a.cargo).toEqual(b.cargo);
    expect(a.hits).toBe(b.hits);
  });
});
