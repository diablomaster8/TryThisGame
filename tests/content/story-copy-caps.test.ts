import { describe, expect, it } from 'vitest';
import { EDU_CAMPAIGN_2_SPROUT } from '../../src/content/edu-campaign-2-sprout';
import { LINE_LK_EDU } from '../../src/content/lines-lk';
import { SIDE_STORY_S24 } from '../../src/content/side-stories-s24';
import { SIDE_STORY_S30 } from '../../src/content/side-stories-s30';
import type { EduScene } from '../../src/content/types';

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function assertSproutSceneWordCap(scene: EduScene, maxWords = 14): void {
  for (const line of scene.lines) {
    expect(wordCount(line.text), `${scene.id} line: ${line.text}`).toBeLessThanOrEqual(maxWords);
  }
  for (const lesson of scene.lessons) {
    for (const line of lesson.prompt ?? []) {
      expect(wordCount(line.text), `${scene.id} prompt: ${line.text}`).toBeLessThanOrEqual(maxWords);
    }
    for (const opt of lesson.options ?? []) {
      for (const line of opt.reply) {
        expect(wordCount(line.text), `${scene.id} reply: ${line.text}`).toBeLessThanOrEqual(maxWords);
      }
    }
  }
}

describe('Story & Learning Grove copy length caps', () => {
  it('keeps S24 and S30 side-story lines within 160 characters for mobile viewports', () => {
    for (const quest of [...SIDE_STORY_S24, ...SIDE_STORY_S30]) {
      const scenes = [
        ...quest.steps.flatMap((step) => [step.scene, ...(step.done ? [step.done] : [])]),
        quest.complete,
      ];
      for (const scene of scenes) {
        const lines = [
          ...scene.lines,
          ...(scene.choices ?? []).flatMap((choice) => choice.then ?? []),
        ];
        for (const line of lines) {
          expect(line.text.length, `${quest.id}/${scene.id}: ${line.text}`).toBeLessThanOrEqual(160);
        }
      }
    }
  });

  it('keeps c7-stillness-3 and lk05-log Sprout lines within the 14-word cap', () => {
    const c7Stillness3 = EDU_CAMPAIGN_2_SPROUT.scenes.find(
      (s) => s.id === 'sprout:c7-stillness-3' || s.id === 'c7-stillness-3',
    );
    expect(c7Stillness3).toBeDefined();
    assertSproutSceneWordCap(c7Stillness3!);

    const lk05 = LINE_LK_EDU.sprout.find((q) => q.of === 'lk05' || q.id === 'sprout:lk05');
    expect(lk05).toBeDefined();
    const lk05Log = lk05!.scenes.find((s) => s.id === 'sprout:lk05-log' || s.id === 'lk05-log');
    expect(lk05Log).toBeDefined();
    assertSproutSceneWordCap(lk05Log!);
  });
});
