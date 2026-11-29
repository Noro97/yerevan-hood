import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { LANGS, getLang, setLang, onLangChange, t, chapterName, difficultyName, weaponLabel, bossLabel, getStory } from "../../src/core/i18n.js";

describe("Single-language localization (i18n)", () => {
  it("defaults to Armenian and switches cleanly between HY / RU / EN without duplicates", () => {
    setLang("hy");
    assert.equal(getLang(), "hy");
    assert.equal(t("playerName"), "ԴԱՎՈ");
    assert.equal(chapterName(1), "ԲԱԿԸ");
    assert.ok(!t("playerName").includes("DAVO"), "no English duplicate in Armenian mode");
    assert.ok(!chapterName(1).includes("YARD"), "no English duplicate in chapter name");

    const seen = [];
    const off = onLangChange((lang) => seen.push(lang));
    setLang("ru");
    assert.equal(getLang(), "ru");
    assert.equal(t("playerName"), "ДАВО");
    assert.equal(chapterName(2), "РЫНОК");
    assert.equal(bossLabel("vacho"), "ЧЁРНЫЙ ВАЧО");
    assert.equal(weaponLabel("stick"), "БИТА");

    setLang("en");
    assert.equal(getLang(), "en");
    assert.equal(t("playerName"), "DAVO");
    assert.equal(chapterName(3), "THE GORGE");
    assert.equal(bossLabel("vacho"), "SEV VACHO");
    assert.equal(weaponLabel("lid"), "LID");
    assert.deepEqual(seen, ["ru", "en"]);
    off();

    // Restore default Armenian so subsequent tests run under default locale
    setLang("hy");
  });

  it("provides complete story scripts and key-complete control hints in all 3 languages", () => {
    const requiredKeys = ["WASD", "J/Z", "K/X", "SPACE", "E ", "L/Shift", "U ", "Esc", "M ", "B "];
    for (const lang of LANGS) {
      const hint = t("controlsHint", null, lang);
      for (const k of requiredKeys) {
        assert.ok(hint.includes(k), `${lang} controlsHint missing ${k.trim()}`);
      }
      for (const scene of ["intro", "pre3", "post3", "pre6", "post6", "pre9", "ending"]) {
        const lines = getStory(scene, lang);
        assert.ok(lines.length > 0, `${lang} story.${scene} non-empty`);
        for (const line of lines) {
          assert.ok(line.name && line.face && line.text, `${lang} story.${scene} entry valid`);
        }
      }
      for (const diff of ["easy", "normal", "hard"]) {
        assert.ok(difficultyName(diff, lang).length > 0, `${lang} difficultyName(${diff}) non-empty`);
      }
      for (const touchKey of ["touchThrow", "touchRoll", "touchJump", "touchKick", "touchPunch", "styleTier1", "styleTier2", "styleTier3", "parryShout", "parryRicochet", "padBtn", "padModalTitle", "padScanHint", "padStatusWait", "padStatusReady", "padScanQrBtn", "padQrTitle", "padQrNoCam"]) {
        const lbl = t(touchKey, null, lang);
        assert.ok(lbl && lbl !== touchKey, `${lang} ${touchKey} localized`);
      }
    }
  });
});
