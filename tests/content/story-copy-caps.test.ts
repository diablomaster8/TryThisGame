import { describe, expect, it } from 'vitest';
import { ATLAS_A01 } from '../../src/content/atlas-a01';
import { ATLAS_A17 } from '../../src/content/atlas-a17';
import { ATLAS_A29 } from '../../src/content/atlas-a29';
import { BARKS, BYTE_LACE_BARKS } from '../../src/content/barks';
import { BOOK1_CHAPTERS, BOOK1_SCENES } from '../../src/content/campaign-book1';
import { BOOK2_CHAPTERS, BOOK2_SCENES } from '../../src/content/campaign-book2';
import { BOOK3_CHAPTERS, BOOK3_SCENES } from '../../src/content/campaign-book3';
import { CHATTER } from '../../src/content/chatter';
import { EDU_CAMPAIGN_2_SPROUT } from '../../src/content/edu-campaign-2-sprout';
import { EDU_LANG_HEBREW_SPROUT } from '../../src/content/edu-lang-hebrew-sprout';
import { EDU_LANG_JAPANESE_SPROUT } from '../../src/content/edu-lang-japanese-sprout';
import { FESTIVAL_GAGS } from '../../src/content/festival-gags';
import { LINE_LK_EDU } from '../../src/content/lines-lk';
import { SIDE_STORY_S24 } from '../../src/content/side-stories-s24';
import { SIDE_STORY_S30 } from '../../src/content/side-stories-s30';
import type { EduScene, Quest } from '../../src/content/types';
import { WORLD_GAGS } from '../../src/content/world-gags';
import { aloneWarning } from '../../src/ui/co-play';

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

function assertQuestLinesCap(quests: readonly Quest[], maxChars = 160): void {
  for (const quest of quests) {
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
        expect(line.text.length, `${quest.id}/${scene.id}: ${line.text}`).toBeLessThanOrEqual(
          maxChars,
        );
      }
    }
  }
}

describe('Story & Learning Grove copy length caps', () => {
  it('keeps S24, S30, and Atlas A01/A17/A29 lines within 160 characters for mobile viewports', () => {
    assertQuestLinesCap([...SIDE_STORY_S24, ...SIDE_STORY_S30, ...ATLAS_A01, ...ATLAS_A17, ...ATLAS_A29]);
  });

  it('keeps campaign chapter goalText <= 60 chars and hint <= 70 chars', () => {
    for (const ch of [...BOOK1_CHAPTERS, ...BOOK2_CHAPTERS, ...BOOK3_CHAPTERS]) {
      expect(ch.goalText.length, `ch ${ch.n} goalText: ${ch.goalText}`).toBeLessThanOrEqual(60);
      expect(ch.hint.length, `ch ${ch.n} hint: ${ch.hint}`).toBeLessThanOrEqual(70);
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

  it('provides childSay prompts so solo Sprout players never hear grown-up-only wording in checked packs', () => {
    const scenes: EduScene[] = [
      ...EDU_CAMPAIGN_2_SPROUT.scenes,
      ...EDU_LANG_HEBREW_SPROUT.flatMap((q) => q.scenes),
      ...EDU_LANG_JAPANESE_SPROUT.flatMap((q) => q.scenes),
      ...LINE_LK_EDU.sprout.flatMap((q) => q.scenes),
    ];
    for (const sc of scenes) {
      for (const line of sc.lines) {
        expect(aloneWarning(line.text, line.childSay), `${sc.id}: ${line.text}`).toBeNull();
      }
      for (const lesson of sc.lessons) {
        for (const line of lesson.prompt ?? []) {
          expect(aloneWarning(line.text, line.childSay), `${sc.id} prompt: ${line.text}`).toBeNull();
        }
        for (const line of lesson.lines ?? []) {
          expect(aloneWarning(line.text, line.childSay), `${sc.id} do: ${line.text}`).toBeNull();
        }
      }
    }
  });

  it('keeps Keeper barks, chatter, and world/festival gags crisp for mobile viewports', () => {
    for (const [keeper, sets] of Object.entries(BARKS)) {
      for (const set of sets) {
        for (const line of set.lines) {
          expect(line.length, `bark ${keeper}: ${line}`).toBeLessThanOrEqual(100);
        }
      }
    }
    for (const [kind, lines] of Object.entries(BYTE_LACE_BARKS)) {
      for (const line of lines) {
        expect(line.length, `byte lace ${kind}: ${line}`).toBeLessThanOrEqual(100);
      }
    }
    for (const [pair, exchanges] of Object.entries(CHATTER)) {
      for (const ex of exchanges) {
        for (const line of ex.lines) {
          expect(line.text.length, `chatter ${pair}: ${line.text}`).toBeLessThanOrEqual(120);
        }
      }
    }
    for (const gag of WORLD_GAGS) {
      for (const line of gag.lines) {
        expect(line.text.length, `world gag ${gag.id}: ${line.text}`).toBeLessThanOrEqual(160);
      }
    }
    for (const [season, scene] of Object.entries(FESTIVAL_GAGS)) {
      for (const line of scene.lines) {
        expect(line.text.length, `festival gag ${season}: ${line.text}`).toBeLessThanOrEqual(160);
      }
    }
  });

  it('gives every Keeper at least 13 everyday barks and keeps chatter pair keys sorted', () => {
    for (const [keeper, sets] of Object.entries(BARKS)) {
      const everydayCount = sets
        .filter((s) => !s.when && (s.from === 0 || s.from >= 12))
        .reduce((sum, s) => sum + s.lines.length, 0);
      expect(everydayCount, `keeper ${keeper} everyday barks`).toBeGreaterThanOrEqual(26);
    }
    for (const pair of Object.keys(CHATTER)) {
      const [a, b] = pair.split('|');
      expect(a && b && a < b, `chatter pair key ${pair} must be sorted a|b`).toBe(true);
    }
  });

  it('has at least 20 chatter pairs with >=5 exchanges each and keeps campaign scene lines <= 220 chars', () => {
    const pairs = Object.entries(CHATTER);
    expect(pairs.length).toBeGreaterThanOrEqual(20);
    for (const [pair, exchanges] of pairs) {
      expect(exchanges.length, `chatter pair ${pair} exchanges`).toBeGreaterThanOrEqual(5);
    }
    for (const scene of [...BOOK1_SCENES, ...BOOK2_SCENES, ...BOOK3_SCENES]) {
      const allLines = [
        ...scene.lines,
        ...(scene.choices ?? []).flatMap((c) => c.then ?? []),
      ];
      for (const line of allLines) {
        expect(line.text.length, `scene ${scene.id}: ${line.text}`).toBeLessThanOrEqual(220);
      }
    }
  });
});
