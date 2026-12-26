import { describe, expect, it } from 'vitest';
import * as EDU from '../../src/content/edu';
import { LOGGED_EXTRA } from '../../src/content/storyline-logged';
import { registerEduContent, sceneFor } from '../../src/sim/story-scenes';
import { c, campaignWorld } from './campaign-driver';

registerEduContent(EDU);

for (const band of ['main', 'reader', 'sprout'] as const) {
  describe(band, () => {
    it.each(['s9-gate', 's9-gate-family'])('%s lets Corvin ask at dawn only after a skip', (id) => {
      const { world } = campaignWorld();
      const play = () => sceneFor(world, id, band)!;
      const vigil = play();
      c(world).flags.s9Jumped = true;
      const dawn = play();
      const ask = dawn.lines.findIndex((l) => l.text.includes('May I come in?'));
      expect(ask).toBeGreaterThanOrEqual(0);
      expect(dawn.lines.findIndex((l) => l.text.includes('grey ear'))).toBeGreaterThan(ask);
      expect(vigil.lines.some((l) => l.text.includes('May I come in?'))).toBe(false);
      expect(dawn.choices).toEqual(vigil.choices);
      expect(dawn.lessons).toEqual(vigil.lessons);
    });

    it.each(['c12-walk-alone', 'c12-walk-you'])('%s shows the opening from the hill', (id) => {
      const { world } = campaignWorld();
      const view = () =>
        sceneFor(world, id, band)!
          .lines.map((l) => l.text)
          .join(' ');
      const keep = view();
      c(world).flags.letThemGo = true;
      expect(view()).toContain('where the gate used to be');
      expect(keep).not.toContain('where the gate used to be');
    });
  });
}

it('Juno offers to wait only after losing a partner and inviting her', () => {
  const reunion = LOGGED_EXTRA.filter((s) => s.lines.some((l) => l.text.includes('We can wait.')));
  expect(reunion.map((s) => s.id)).toEqual(['l-end-one-short-stayed']);
  expect(reunion[0]?.lines.at(-2)?.text).toContain('A week later');
});
