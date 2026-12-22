import { Container, Graphics, Sprite, Text } from "pixi.js";
import { ARM_FONT } from "../core/Constants.js";
import { t } from "../core/i18n.js";
import { textureManager } from "../core/TextureManager.js";

export class DialogueView extends Container {
  constructor(W, H) {
    super();
    this.visible = false;

    const panelW = W - 120, panelH = 122;
    const panelX = 60, panelY = H - panelH - 18;

    this.panel = new Graphics();
    this.panel.roundRect(panelX - 3, panelY + 4, panelW + 6, panelH + 4, 14).fill({ color: 0x05020a, alpha: 0.55 });
    this.panel.roundRect(panelX, panelY, panelW, panelH, 12).fill({ color: 0x140d22, alpha: 0.94 });
    this.panel.roundRect(panelX + 16, panelY + 1, panelW - 32, 3, 2).fill({ color: 0xe89a38, alpha: 0.9 });
    this.panel.roundRect(panelX, panelY, panelW, panelH, 12).stroke({ width: 2, color: 0x6b5292 });
    this.panel.eventMode = "static";
    this.panel.cursor = "pointer";
    this.panel.on("pointertap", (e) => {
      e.stopPropagation();
      this.advance();
    });
    this.addChild(this.panel);

    this.portraitFrame = new Graphics();
    this.portraitFrame.roundRect(panelX + 16, panelY + 18, 76, 76, 10).fill({ color: 0x201534 });
    this.portraitFrame.roundRect(panelX + 16, panelY + 18, 76, 76, 10).stroke({ width: 2, color: 0xffd98a });
    this.addChild(this.portraitFrame);

    this.portraitSlot = new Container();
    this.portraitSlot.position.set(panelX + 20, panelY + 22);
    this.portraitSprite = new Sprite();
    this.portraitSprite.anchor.set(0, 0);
    this.portraitSlot.addChild(this.portraitSprite);
    this.addChild(this.portraitSlot);

    this.nameText = new Text({
      text: "",
      style: { fontFamily: ARM_FONT, fontSize: 15, fill: 0xffd98a, fontWeight: "900", letterSpacing: 1.2 },
    });
    this.nameText.position.set(panelX + 108, panelY + 14);
    this.addChild(this.nameText);

    this.bodyText = new Text({
      text: "",
      style: {
        fontFamily: ARM_FONT,
        fontSize: 15,
        fill: 0xf2ebf9,
        fontWeight: "500",
        wordWrap: true,
        wordWrapWidth: panelW - 134,
        lineHeight: 21,
      },
    });
    this.bodyText.position.set(panelX + 108, panelY + 40);
    this.addChild(this.bodyText);

    this.hint = new Text({
      text: t("dialogueHint"),
      style: { fontFamily: ARM_FONT, fontSize: 12.5, fill: 0xd4b6ff, fontWeight: "700" },
    });
    this.hint.anchor.set(1, 1);
    this.hint.position.set(panelX + panelW - 14, panelY + panelH - 12);
    this.addChild(this.hint);

    // fills while an advance key is held; the dialogue skips when it's full
    this.skipBar = new Graphics();
    this.skipBar.position.set(panelX + panelW - 14, panelY + panelH - 8);
    this.addChild(this.skipBar);
    this.skipWidth = 150;

    this.lines = [];
    this.idx = 0;
    this.chars = 0;
    this.onDone = null;
    this.t = 0;
  }

  refreshLanguage() {
    this.hint.text = t("dialogueHint");
  }

  show(lines, onDone) {
    this.lines = lines;
    this.idx = 0;
    this.chars = 0;
    this.onDone = onDone;
    this.visible = true;
    this.refreshLanguage();
    this.refreshSpeaker();
  }

  refreshSpeaker() {
    const line = this.lines[this.idx];
    if (!line) return;
    this.nameText.text = line.name;
    const tex = textureManager.textures.portraits[line.face] || textureManager.textures.portraits.davo;
    if (tex) {
      this.portraitSprite.texture = tex;
      this.portraitSprite.width = 68;
      this.portraitSprite.height = 68;
    }
  }

  advance() {
    const line = this.lines[this.idx];
    if (!line) return;

    if (this.chars < line.text.length) {
      this.chars = line.text.length;
      return;
    }

    this.idx++;
    this.chars = 0;
    if (this.idx >= this.lines.length) {
      this.visible = false;
      const cb = this.onDone;
      this.onDone = null;
      if (cb) cb();
    } else {
      this.refreshSpeaker();
    }
  }

  skip() {
    this.idx = this.lines.length;
    this.chars = 0;
    this.visible = false;
    this.setSkipProgress(0);
    const cb = this.onDone;
    this.onDone = null;
    if (cb) cb();
  }

  /** Drops the conversation without running its onDone (a restart must not resume the old story beat). */
  close() {
    this.lines = [];
    this.idx = 0;
    this.chars = 0;
    this.onDone = null;
    this.visible = false;
    this.setSkipProgress(0);
  }

  setSkipProgress(p) {
    this.skipBar.clear();
    if (p <= 0) return;
    this.skipBar.rect(-this.skipWidth, 0, this.skipWidth * Math.min(1, p), 3).fill(0xd4b6ff);
  }

  update(dt) {
    this.t += dt;
    const line = this.lines[this.idx];
    if (!line) return;

    if (this.chars < line.text.length) {
      this.chars += dt * 1.3;
    }
    this.bodyText.text = line.text.slice(0, Math.floor(this.chars));
    this.hint.alpha = this.chars >= line.text.length ? 0.65 + Math.sin(this.t * 0.12) * 0.35 : 0.2;
  }

  get active() {
    return this.visible;
  }
}
