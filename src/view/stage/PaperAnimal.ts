import { Container, Graphics, Text } from "pixi.js";
import type { AgeGroup, Condition, Species } from "../../contracts";
import { translate, type Locale } from "../../i18n";

function shade(color: number, amount: number): number {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  const mix = (c: number) =>
    Math.round(amount >= 0 ? c + (255 - c) * amount : c * (1 + amount));
  return (mix(r) << 16) | (mix(g) << 8) | mix(b);
}

const AGE_SCALE: Record<AgeGroup, number> = {
  baby: 0.76,
  young: 0.88,
  adult: 1,
  senior: 0.96,
};

const AGE_COLLAR: Record<AgeGroup, number> = {
  baby: 0x5f7f8f,
  young: 0x7c8b6f,
  adult: 0xc4552d,
  senior: 0x8c8a82,
};

/**
 * A paper-cut animal. Pure Pixi, no game state. The stage positions it and
 * tells it how to feel.
 */
export class PaperAnimal extends Container {
  readonly bob = new Container();
  private readonly selection = new Graphics();
  private readonly health = new Graphics();
  private condition: Condition;
  private readonly badge = new Container();
  private readonly badgeBg = new Graphics();
  private readonly badgeText = new Text({
    text: "",
    style: {
      fontFamily: "Avenir Next, Segoe UI, \"PingFang HK\", \"Noto Sans TC\", sans-serif",
      fontSize: 9,
      fontWeight: "700",
      fill: 0xfffaf0,
    },
  });
  readonly nameText = new Text({
    text: "",
    style: {
      fontFamily: "Iowan Old Style, Palatino, Georgia, \"Noto Serif TC\", \"Songti TC\", \"PingFang HK\", serif",
      fontSize: 10,
      fontWeight: "600",
      fill: 0x211d19,
      align: "center",
      wordWrap: true,
      wordWrapWidth: 96,
    },
  });
  private moodKey = "";
  private readonly phase = Math.random() * Math.PI * 2;

  constructor(
    readonly species: Species,
    private readonly coat: number,
    private readonly age: AgeGroup,
    condition: Condition
  ) {
    super();
    this.condition = condition;
    this.eventMode = "none";
    this.selection.roundRect(-34, -38, 68, 72, 12).stroke({ width: 2.5, color: 0xc4552d });
    this.selection.visible = false;
    this.addChild(this.selection, this.bob);
    this.draw();
    const ageScale = AGE_SCALE[age];
    this.bob.scale.set(ageScale);
    this.selection.scale.set(ageScale);
    this.nameText.anchor.set(0.5, 0);
    this.nameText.y = 30 + 10 * ageScale;
    this.addChild(this.nameText);

    this.badge.addChild(this.badgeBg, this.badgeText);
    this.badgeText.anchor.set(0.5);
    this.badge.visible = false;
    this.badge.y = -30 - 4 * ageScale;
    this.addChild(this.badge);
  }

  setCondition(condition: Condition) {
    if (this.condition === condition) return;
    this.condition = condition;
    this.drawHealth();
  }

  private drawHealth() {
    this.health.clear();
    const bad = this.condition === "sick" || this.condition === "injured";
    this.health.visible = bad;
    if (!bad) return;
    const color = this.condition === "injured" ? 0xa63a2b : 0x5f7f8f;
    if (this.species === "dog") {
      this.health.roundRect(-25, 1, 46, 18, 8).fill(color, 0.18);
    } else if (this.species === "cat") {
      this.health.roundRect(-16, 1, 32, 17, 8).fill(color, 0.18);
    } else {
      this.health.ellipse(0, 2, 18, 12).fill(color, 0.18);
    }
    this.health
      .moveTo(-10, 5)
      .lineTo(10, 13)
      .stroke({ width: 4, color: 0xf3ebdd, alpha: 0.85, cap: "round" });
    this.health
      .moveTo(-1, 2)
      .lineTo(3, 6)
      .stroke({ width: 3, color: 0xf3ebdd, alpha: 0.85, cap: "round" });
  }

  setSelected(selected: boolean) {
    this.selection.visible = selected;
  }

  setMood(stress: number, status: string, isNew: boolean, locale: Locale = "en") {
    const key = `${stress}|${status}|${isNew}|${locale}`;
    if (key === this.moodKey) return;
    this.moodKey = key;

    let text = "";
    let color = 0xc4552d;
    if (isNew) {
      text = translate(locale, "stage.new");
    } else if (status === "medical") {
      text = translate(locale, "stage.clinic");
      color = 0x5f7f8f;
    } else if (status === "floor") {
      text = translate(locale, "stage.floor");
      color = 0x7c8b6f;
    } else if (status === "foster") {
      text = translate(locale, "stage.fosterStatus");
      color = 0x4f6b4a;
    } else if (stress >= 78) {
      text = "!";
      color = 0xa63a2b;
    }

    if (!text) {
      this.badge.visible = false;
      return;
    }
    this.badge.visible = true;
    this.badgeText.text = text;
    const width = Math.max(20, this.badgeText.width + 10);
    this.badgeBg.clear();
    this.badgeBg
      .roundRect(-width / 2, -8, width, 16, 4)
      .fill(color)
      .stroke({ width: 1, color: 0x211d19, alpha: 0.18 });
  }

  setMoodOffset(time: number, stress: number) {
    const calm = Math.sin(time * 0.0016 + this.phase) * 1.6;
    const jitter = stress >= 70 ? Math.sin(time * 0.02 + this.phase) * 1.4 : 0;
    this.bob.y = calm;
    this.bob.x = jitter;
    this.badge.rotation = stress >= 78 && this.badge.visible ? Math.sin(time * 0.01) * 0.05 : 0;
  }

  private draw() {
    const g = new Graphics();
    const dark = shade(this.coat, -0.35);
    const light = shade(this.coat, 0.28);
    const ink = 0x211d19;

    const shadow = new Graphics();
    shadow.alpha = 0.14;
    shadow.fill(0x000000);
    this.bob.addChild(shadow);

    if (this.species === "dog") {
      shadow.ellipse(0, 24, 29, 6).fill(0x000000);
      g.roundRect(-26, -2, 48, 23, 10).fill(this.coat);
      if (this.coat === 0xb98a5e) g.ellipse(-8, 3, 11, 7).fill(light);
      g.ellipse(-2, 15, 20, 7).fill(light);
      // legs
      g.roundRect(-21, 16, 6, 12, 3).fill(dark);
      g.roundRect(-9, 17, 6, 11, 3).fill(dark);
      g.roundRect(4, 17, 6, 11, 3).fill(dark);
      g.roundRect(15, 15, 6, 12, 3).fill(dark);
      // head
      g.circle(20, -10, 12).fill(this.coat);
      // floppy ears
      g.poly([8, -18, 3, -3, 15, -7]).fill(dark);
      g.poly([31, -18, 37, -3, 25, -7]).fill(dark);
      // snout and nose
      g.ellipse(28, -4, 7, 5).fill(light);
      g.circle(32, -5, 1.7).fill(ink);
      // eye
      g.circle(23, -13, 1.7).fill(ink);
      // tail
      g.poly([-26, 4, -37, -7, -31, -12]).fill(dark);
      // collar
      g.roundRect(11, 1, 14, 4, 2).fill(AGE_COLLAR[this.age]);
    } else if (this.species === "cat") {
      shadow.ellipse(0, 20, 22, 5).fill(0x000000);
      g.roundRect(-17, -2, 34, 21, 10).fill(this.coat);
      if (this.coat === 0xb98a5e) g.ellipse(-8, 2, 10, 6).fill(light);
      g.ellipse(0, 13, 15, 6).fill(light);
      g.roundRect(-13, 15, 5, 10, 2).fill(dark);
      g.roundRect(1, 15, 5, 10, 2).fill(dark);
      g.roundRect(10, 15, 5, 10, 2).fill(dark);
      // head
      g.circle(16, -12, 12).fill(this.coat);
      // pointy ears
      g.poly([6, -20, 9, -34, 17, -23]).fill(this.coat);
      g.poly([19, -23, 27, -34, 27, -19]).fill(this.coat);
      g.poly([8, -21, 10, -30, 15, -23]).fill(0xd98362);
      g.poly([21, -23, 26, -30, 26, -21]).fill(0xd98362);
      // collar
      g.roundRect(9, -1, 13, 3, 1.5).fill(AGE_COLLAR[this.age]);
      // face
      g.ellipse(18, -8, 6, 4).fill(light);
      g.circle(13, -14, 1.7).fill(ink);
      g.circle(21, -14, 1.7).fill(ink);
      g.circle(18, -9, 1.4).fill(ink);
      // whiskers
      g.moveTo(21, -8).lineTo(30, -11).stroke({ width: 1, color: ink, alpha: 0.5 });
      g.moveTo(21, -7).lineTo(30, -5).stroke({ width: 1, color: ink, alpha: 0.5 });
      // tail
      g.moveTo(-17, 8)
        .quadraticCurveTo(-34, 4, -28, -14)
        .stroke({ width: 4, color: dark, cap: "round" });
    } else {
      shadow.ellipse(0, 18, 16, 4).fill(0x000000);
      g.ellipse(0, 2, 16, 13).fill(this.coat);
      g.ellipse(-5, 6, 10, 7).fill(light);
      g.circle(11, -6, 9).fill(this.coat);
      g.poly([18, -6, 26, -3, 18, -1]).fill(0xe0a33e);
      g.circle(13, -9, 1.5).fill(ink);
      g.poly([-15, 2, -25, -4, -18, 9]).fill(dark);
      g.moveTo(-2, 12).lineTo(-4, 18).stroke({ width: 2, color: dark });
      g.moveTo(4, 12).lineTo(5, 18).stroke({ width: 2, color: dark });
      g.roundRect(-3, 14, 6, 3, 1).fill(AGE_COLLAR[this.age]);
    }

    this.bob.addChild(g, this.health);
    this.drawHealth();
  }
}
