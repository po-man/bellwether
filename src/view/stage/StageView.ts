import { Application, Container, Graphics, Rectangle, Text } from "pixi.js";
import type { AnimalVM, GameViewModel, KennelVM, ViewEvent } from "../../contracts";
import type { StageFocus } from "../api";
import { translate, type Locale, type MessageKey } from "../../i18n";
import { COAT } from "../theme";
import { PaperAnimal } from "./PaperAnimal";

const W = 1280;
const H = 720;

const DOG = { x: 42, y: 182, w: 112, h: 148, cols: 5, gx: 12, gy: 14 };
const CAT = { x: 724, y: 182, w: 78, h: 148, cols: 6, gx: 8, gy: 14 };
const SMALL = { x: 44, y: 590, w: 62, h: 66, gx: 12 };
const FOSTER = { x: 792, y: 596, w: 122, h: 64, gx: 14 };
const BENCH = { x: 220, y: 598, w: 520, h: 56 };

const FONT_SERIF = "Iowan Old Style, Palatino, Georgia, \"Noto Serif TC\", \"Songti TC\", \"PingFang HK\", serif";
const FONT_SANS = "Avenir Next, Segoe UI, \"PingFang HK\", \"Noto Sans TC\", sans-serif";

function n(hex: string): number {
  return Number.parseInt(hex.replace("#", ""), 16);
}

const C = {
  ink: n("#211d19"),
  inkSoft: n("#4a4239"),
  paper: n("#f3ebdd"),
  paper2: n("#e9deca"),
  paper3: n("#dccdb2"),
  wall: n("#efe5d3"),
  floor: n("#d9c5a2"),
  floorDark: n("#c9b18b"),
  rust: n("#c4552d"),
  rustSoft: n("#d98362"),
  sage: n("#7c8b6f"),
  green: n("#4f6b4a"),
  blue: n("#5f7f8f"),
  red: n("#a63a2b"),
  amber: n("#e0a33e"),
  sky: n("#bfd4d6"),
  white: n("#fffaf0"),
};

interface Placement {
  x: number;
  y: number;
  scale: number;
  stress: number;
  status: string;
  isNew: boolean;
  kind: "kennel" | "foster" | "overflow" | "small";
}

interface Tween {
  obj: Container;
  from: { x: number; y: number; alpha: number; scale: number };
  to: { x: number; y: number; alpha: number; scale: number };
  t: number;
  dur: number;
  onDone?: () => void;
}

interface KennelView {
  container: Container;
  openTag: Text;
  animalId: string | null;
}

export interface StageCallbacks {
  onSelect(id: string | null): void;
}

export class StageView {
  private app: Application | null = null;
  private locale: Locale = "en";
  private disposed = false;
  private world = new Container();
  private layers = {
    bg: new Container(),
    room: new Container(),
    kennels: new Container(),
    animals: new Container(),
    fx: new Container(),
  };
  private animalSprites = new Map<string, PaperAnimal>();
  private exiting = new Set<string>();
  private placements = new Map<string, Placement>();
  private kennelViews = new Map<string, KennelView>();
  private fosterViews = new Map<string, KennelView>();
  private smallViews: KennelView[] = [];
  private callbacks: StageCallbacks | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private host: HTMLElement | null = null;
  private tweens: Tween[] = [];
  private lastRevision = -1;
  private lastVm: GameViewModel | null = null;
  private focus: StageFocus = "all";
  private nightLayer = new Graphics();
  private beam = new Graphics();
  private lampGlow = new Graphics();
  private overflowBadge = new Container();
  private t(key: MessageKey, params?: Record<string, string | number>): string {
    return translate(this.locale, key, params);
  }

  private overflowBadgeText = new Text({
    text: "",
    style: {
      fontFamily: FONT_SANS,
      fontSize: 10,
      fontWeight: "700",
      fill: 0xfffaf0,
    },
  });

  async mount(
    host: HTMLElement,
    callbacks: StageCallbacks,
    locale: Locale = "en"
  ): Promise<void> {
    this.host = host;
    this.callbacks = callbacks;
    this.locale = locale;
    this.disposed = false;
    const app = new Application();
    await app.init({
      width: 1280,
      height: 720,
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
    });
    if (this.disposed) {
      app.destroy(true, { children: true });
      return;
    }
    this.app = app;
    host.appendChild(app.canvas);
    app.canvas.style.width = "100%";
    app.canvas.style.height = "100%";
    app.canvas.style.display = "block";

    this.world.addChild(
      this.layers.bg,
      this.layers.room,
      this.layers.kennels,
      this.layers.animals,
      this.layers.fx
    );
    app.stage.addChild(this.world);

    this.drawRoom();
    this.drawNight();
    this.nightLayer.eventMode = "none";
    this.beam.eventMode = "none";
    this.lampGlow.eventMode = "none";
    this.layers.room.addChild(this.beam);
    this.layers.fx.addChild(this.nightLayer, this.lampGlow, this.overflowBadge);
    const badgeBg = new Graphics();
    badgeBg.roundRect(0, 0, 42, 24, 4).fill(C.rust).stroke({ width: 1, color: C.ink, alpha: 0.2 });
    this.overflowBadgeText.anchor.set(0.5);
    this.overflowBadgeText.x = 21;
    this.overflowBadgeText.y = 12;
    this.overflowBadge.addChild(badgeBg, this.overflowBadgeText);
    this.overflowBadge.x = BENCH.x + BENCH.w - 44;
    this.overflowBadge.y = BENCH.y + 8;
    this.overflowBadge.visible = false;
    this.overflowBadge.eventMode = "none";
    this.buildEmptyShelter();

    app.stage.eventMode = "static";
    app.stage.hitArea = new Rectangle(0, 0, W, H);
    app.stage.on("pointertap", () => this.callbacks?.onSelect(null));

    app.ticker.add(() => this.tick(app.ticker.deltaMS));

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    window.addEventListener("resize", this.resize);
    this.resize();

    if (this.lastVm) this.render(this.lastVm, []);
  }

  render(vm: GameViewModel, events: ViewEvent[], locale: Locale = this.locale): void {
    this.lastVm = vm;
    this.locale = locale;
    if (!this.app) return;
    if (vm.revision === this.lastRevision) return;
    this.lastRevision = vm.revision;

    this.playEvents(vm, events);

    const next = new Map<string, Placement>();
    for (const kennel of vm.kennels) {
      if (!kennel.animal) continue;
      if (kennel.kind === "small") {
        const idx = Math.max(0, Number.parseInt(kennel.id.slice(6), 10) - 1);
        const rect = this.smallRect(idx);
        const view = this.smallViews[idx];
        next.set(kennel.animal.id, {
          x: rect.x + rect.w / 2,
          y: rect.y + rect.h * 0.62,
          scale: 0.78,
          stress: kennel.animal.stress,
          status: kennel.animal.status,
          isNew: kennel.animal.isNew,
          kind: "small",
        });
        if (view) { view.openTag.visible = false; view.animalId = kennel.animal.id; }
        continue;
      }
      const view = this.kennelViews.get(kennel.id);
      if (!view) continue;
      const rect = this.kennelRect(kennel);
      next.set(kennel.animal.id, {
        x: rect.x + rect.w / 2,
        y: rect.y + rect.h * 0.58,
        scale: 1,
        stress: kennel.animal.stress,
        status: kennel.animal.status,
        isNew: kennel.animal.isNew,
        kind: "kennel",
      });
      view.openTag.visible = false;
      view.animalId = kennel.animal.id;
    }
    for (const f of vm.fosters) {
      if (!f.animal) continue;
      const idx = vm.fosters.findIndex((x) => x.id === f.id);
      const rect = this.fosterRect(idx);
      next.set(f.animal.id, {
        x: rect.x + rect.w / 2,
        y: rect.y + 26,
        scale: 0.96,
        stress: f.animal.stress,
        status: f.animal.status,
        isNew: f.animal.isNew,
        kind: "foster",
      });
      const view = this.fosterViews.get(`f${idx}`);
      if (view) {
        view.openTag.visible = false;
        view.animalId = f.animal.id;
      }
    }
    const corridorCapacity = vm.scenario.corridorCapacity;
    vm.overflow.slice(0, corridorCapacity).forEach((animal, i) => {
      next.set(animal.id, {
        x: BENCH.x + 52 + i * 118,
        y: BENCH.y + 18,
        scale: 0.92,
        stress: animal.stress,
        status: animal.status,
        isNew: animal.isNew,
        kind: "overflow",
      });
    });
    const extra = vm.overflow.length - corridorCapacity;
    this.overflowBadge.visible = extra > 0;
    if (extra > 0) this.overflowBadgeText.text = `+${extra}`;

    // Empty-state tags.
    for (const kennel of vm.kennels) {
      if (kennel.kind === "small") {
        const idx = Math.max(0, Number.parseInt(kennel.id.slice(6), 10) - 1);
        const view = this.smallViews[idx];
        if (view) {
          view.openTag.visible = !kennel.animal;
          if (!kennel.animal) view.animalId = null;
        }
        continue;
      }
      const view = this.kennelViews.get(kennel.id);
      if (view) {
        view.openTag.visible = !kennel.animal;
        if (!kennel.animal) view.animalId = null;
      }
    }
    vm.fosters.forEach((f, idx) => {
      const view = this.fosterViews.get(`f${idx}`);
      if (view) {
        view.openTag.visible = !f.animal;
        if (!f.animal) view.animalId = null;
      }
    });

    for (const [id, placement] of next) {
      const animal = this.findAnimal(vm, id);
      if (!animal) continue;
      let sprite = this.animalSprites.get(id);
      if (!sprite) {
        sprite = new PaperAnimal(animal.species, COAT[animal.color], animal.age, animal.condition);
        sprite.x = placement.x;
        sprite.y = placement.y + 18;
        sprite.alpha = 0;
        sprite.scale.set(placement.scale * 0.9);
        this.animalSprites.set(id, sprite);
        this.layers.animals.addChild(sprite);
        this.tweenTo(sprite, placement, 260);
      } else {
        const current = this.placements.get(id);
        if (!current || current.x !== placement.x || current.y !== placement.y) {
          this.tweenTo(sprite, placement, 320);
        }
      }
      sprite.nameText.text = animal.name;
      sprite.nameText.visible = this.focus === "all";
      sprite.setCondition(animal.condition);
      sprite.setMood(animal.stress, animal.status, animal.isNew, this.locale);
      sprite.setSelected(vm.selected?.id === id);
      this.placements.set(id, placement);
    }

    for (const [id, sprite] of this.animalSprites) {
      if (next.has(id) || this.exiting.has(id)) continue;
      this.exiting.add(id);
      this.placements.delete(id);
      this.tweenToExit(sprite, () => {
        sprite.destroy({ children: true });
        this.animalSprites.delete(id);
        this.exiting.delete(id);
      });
    }

    this.updateLighting(vm.day, vm.maxDays, vm.phase);
  }

  setFocus(focus: StageFocus): void {
    if (this.focus === focus) return;
    this.focus = focus;
    for (const sprite of this.animalSprites.values()) {
      sprite.nameText.visible = focus === "all";
    }
    this.resize();
  }

  private cameraBounds(): { x: number; y: number; w: number; h: number } {
    switch (this.focus) {
      case "dog":
        return { x: 24, y: 145, w: 660, h: 385 };
      case "cat":
        return { x: 708, y: 145, w: 540, h: 385 };
      case "small":
        return { x: 24, y: 535, w: 260, h: 170 };
      default:
        return { x: 0, y: 0, w: W, h: H };
    }
  }

  resize = (): void => {
    if (!this.app || !this.host) return;
    const rect = this.host.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));
    this.app.renderer.resize(width, height);
    const bounds = this.cameraBounds();
    // Focused views fill the canvas (cover); the overview always fits the room.
    const scale =
      this.focus === "all"
        ? Math.min(width / bounds.w, height / bounds.h)
        : Math.max(width / bounds.w, height / bounds.h);
    this.world.scale.set(scale);
    this.world.position.set(
      (width - bounds.w * scale) / 2 - bounds.x * scale,
      (height - bounds.h * scale) / 2 - bounds.y * scale
    );
  };

  destroy(): void {
    this.disposed = true;
    window.removeEventListener("resize", this.resize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.app?.destroy(true, { children: true });
    this.app = null;
    this.animalSprites.clear();
    this.placements.clear();
    this.tweens = [];
  }

  private findAnimal(vm: GameViewModel, id: string): AnimalVM | undefined {
    for (const k of vm.kennels) if (k.animal?.id === id) return k.animal;
    for (const f of vm.fosters) if (f.animal?.id === id) return f.animal;
    return vm.overflow.find((a) => a.id === id);
  }

  private kennelRect(k: KennelVM): { x: number; y: number; w: number; h: number } {
    const cfg = k.kind === "dog" ? DOG : CAT;
    const idx = this.indexOfKennel(k.id);
    const col = idx % cfg.cols;
    const row = Math.floor(idx / cfg.cols);
    return {
      x: cfg.x + col * (cfg.w + cfg.gx),
      y: cfg.y + row * (cfg.h + cfg.gy),
      w: cfg.w,
      h: cfg.h,
    };
  }

  private indexOfKennel(id: string): number {
    if (id.startsWith("dog-")) return Number.parseInt(id.slice(4), 10) - 1;
    if (id.startsWith("cat-")) return Number.parseInt(id.slice(4), 10) - 1;
    return 0;
  }

  private smallRect(index: number): { x: number; y: number; w: number; h: number } {
    return { x: SMALL.x + index * (SMALL.w + SMALL.gx), y: SMALL.y, w: SMALL.w, h: SMALL.h };
  }

  private fosterRect(index: number): { x: number; y: number; w: number; h: number } {
    return { x: FOSTER.x + index * (FOSTER.w + FOSTER.gx), y: FOSTER.y, w: FOSTER.w, h: FOSTER.h };
  }

  private buildEmptyShelter() {
    const dogTotal = DOG.cols * 2;
    for (let i = 0; i < dogTotal; i += 1) {
      const id = `dog-${i + 1}`;
      const rect = this.kennelRect({ id, kind: "dog", label: "", animal: null });
      this.addKennelView(id, "dog", rect);
    }
    const catTotal = CAT.cols * 2;
    for (let i = 0; i < catTotal; i += 1) {
      const id = `cat-${i + 1}`;
      const rect = this.kennelRect({ id, kind: "cat", label: "", animal: null });
      this.addKennelView(id, "cat", rect);
    }
    for (let i = 0; i < 2; i += 1) {
      const x = SMALL.x + i * (SMALL.w + SMALL.gx);
      const c = new Container();
      c.x = x;
      c.y = SMALL.y;
      c.eventMode = "static";
      c.cursor = "pointer";
      const bg = new Graphics();
      bg.roundRect(0, 0, SMALL.w, SMALL.h, 6).fill(C.paper2).stroke({ width: 2, color: C.inkSoft, alpha: 0.3 });
      bg.rect(0, SMALL.h - 8, SMALL.w, 8).fill(C.paper3);
      c.addChild(bg);
      const label = this.label(`S${i + 1}`, 9, C.inkSoft, "700");
      label.x = 6;
      label.y = 5;
      c.addChild(label);
      const openTag = this.label(this.t("status.open"), 8, C.inkSoft);
      openTag.anchor.set(0.5);
      openTag.x = SMALL.w / 2;
      openTag.y = SMALL.h / 2 + 8;
      c.addChild(openTag);
      const view: KennelView = { container: c, openTag, animalId: null };
      c.on("pointertap", (e) => {
        e.stopPropagation();
        this.callbacks?.onSelect(view.animalId);
      });
      this.layers.kennels.addChild(c);
      this.smallViews.push(view);
    }
    for (let i = 0; i < 3; i += 1) {
      const rect = this.fosterRect(i);
      const c = new Container();
      c.x = rect.x;
      c.y = rect.y;
      c.eventMode = "static";
      c.cursor = "pointer";
      const bg = new Graphics();
      bg.roundRect(0, 0, rect.w, rect.h, 8).fill(C.white).stroke({ width: 2, color: C.sage, alpha: 0.65 });
      bg.roundRect(6, 6, rect.w - 12, 26, 5).fill(C.sage, 0.25);
      c.addChild(bg);
      const title = this.label(
        this.t(
          (["stage.bottle", "stage.dog", "stage.quiet"] as MessageKey[])[i]
        ),
        7,
        C.sage,
        "700"
      );
      title.x = 8;
      title.y = 3;
      c.addChild(title);
      const openTag = this.label(this.t("status.open"), 8, C.inkSoft);
      openTag.anchor.set(0.5);
      openTag.x = rect.w / 2;
      openTag.y = rect.h - 30;
      c.addChild(openTag);
      c.on("pointertap", (e) => {
        e.stopPropagation();
        this.callbacks?.onSelect(null);
      });
      this.layers.kennels.addChild(c);
      this.fosterViews.set(`f${i}`, { container: c, openTag, animalId: null });
    }
  }

  private addKennelView(
    id: string,
    kind: "dog" | "cat",
    rect: { x: number; y: number; w: number; h: number }
  ) {
    const c = new Container();
    c.x = rect.x;
    c.y = rect.y;
    c.eventMode = "static";
    c.cursor = "pointer";
    const shadow = new Graphics();
    shadow.roundRect(3, 4, rect.w, rect.h, 7).fill(0x000000, 0.12);
    const bg = new Graphics();
    bg.roundRect(0, 0, rect.w, rect.h, 7).fill(C.paper2).stroke({ width: 2, color: C.inkSoft, alpha: 0.32 });
    bg.rect(0, rect.h - 20, rect.w, 20).fill(C.paper3);
    bg.rect(8, 8, rect.w - 16, rect.h - 34).fill(C.wall, 0.55);
    // a little shelf and bowl, so empty kennels still read as rooms
    bg.roundRect(rect.w - 30, rect.h - 36, 20, 5, 2).fill(C.inkSoft, 0.18);
    // Water bowl: rim, shadow and a small blue surface so it reads as a prop.
    bg.ellipse(18, rect.h - 24, 12, 5.5).fill(C.paper).stroke({ width: 1.5, color: C.inkSoft, alpha: 0.45 });
    bg.ellipse(18, rect.h - 25, 9, 3.2).fill(C.blue, 0.55);
    c.addChild(shadow, bg);
    const label = this.label(
      kind === "dog" ? `D${id.slice(4)}` : `C${id.slice(4)}`,
      9,
      C.inkSoft,
      "700"
    );
    label.x = 7;
    label.y = 5;
    c.addChild(label);
    const openTag = this.label(this.t("status.open"), 9, C.inkSoft);
    openTag.anchor.set(0.5);
    openTag.x = rect.w / 2;
    openTag.y = rect.h * 0.52;
    c.addChild(openTag);
    c.on("pointertap", (e) => {
      e.stopPropagation();
      const view = this.kennelViews.get(id);
      this.callbacks?.onSelect(view?.animalId ?? null);
    });
    this.layers.kennels.addChild(c);
    this.kennelViews.set(id, { container: c, openTag, animalId: null });
  }

  private drawRoom() {
    const room = new Graphics();
    room.rect(0, 0, W, 540).fill(C.wall);
    room.rect(0, 540, W, H - 540).fill(C.floor);
    room.rect(0, 530, W, 12).fill(C.floorDark);
    for (let x = 0; x < W; x += 96) {
      room.rect(x, 542, 1, H - 542).fill(C.floorDark, 0.35);
    }
    room.rect(690, 150, 12, 390).fill(C.paper3);
    room.rect(696, 150, 3, 390).fill(C.inkSoft, 0.15);

    // Window.
    room.roundRect(300, 34, 174, 132, 4).fill(C.paper).stroke({ width: 4, color: C.paper2 });
    room.roundRect(308, 42, 158, 116, 2).fill(C.sky);
    room.circle(430, 78, 18).fill(C.amber, 0.9);
    room.rect(386, 42, 5, 116).fill(C.paper);
    room.rect(308, 96, 158, 5).fill(C.paper);
    room.rect(296, 164, 182, 7).fill(C.paper2);

    // Light beam from the window.
    this.beam
      .poly([320, 170, 460, 170, 610, 620, 210, 620])
      .fill(C.amber, 0.12);
    room.rect(0, 0, W, 18).fill(C.paper2);

    // Sign.
    const sign = new Graphics();
    sign.roundRect(536, 18, 208, 44, 4).fill(C.paper).stroke({ width: 2, color: C.inkSoft, alpha: 0.25 });
    this.layers.room.addChild(room, sign);

    const title = this.label(this.t("stage.northWing"), 17, C.ink, "700");
    title.anchor.set(0.5);
    title.x = 640;
    title.y = 33;
    title.style.letterSpacing = 3;
    const sub = this.label(this.t("stage.shelter"), 7, C.inkSoft, "600");
    sub.anchor.set(0.5);
    sub.x = 640;
    sub.y = 51;
    sub.style.letterSpacing = 1.4;

    const dogs = this.label(this.t("stage.dogs"), 9, C.inkSoft, "700");
    dogs.x = DOG.x;
    dogs.y = 162;
    dogs.style.letterSpacing = 2;
    const cats = this.label(this.t("stage.cats"), 9, C.inkSoft, "700");
    cats.x = CAT.x;
    cats.y = 162;
    cats.style.letterSpacing = 2;

    // Shelf.
    const shelf = new Graphics();
    shelf.rect(40, 96, 170, 6).fill(C.paper2);
    for (let i = 0; i < 5; i += 1) {
      shelf.roundRect(48 + i * 31, 66, 22, 30, 2).fill(i % 2 ? C.paper3 : C.paper);
    }

    // Foster rug.
    const rug = new Graphics();
    rug.roundRect(760, 574, 468, 110, 16).fill(C.sage, 0.2);
    rug.roundRect(772, 586, 444, 86, 12).stroke({ width: 2, color: C.sage, alpha: 0.5 });
    // Bench.
    rug.roundRect(BENCH.x, BENCH.y, BENCH.w, BENCH.h, 6).fill(C.floorDark);
    rug.roundRect(BENCH.x + 4, BENCH.y - 8, BENCH.w - 8, 10, 4).fill(C.paper2);
    this.layers.room.addChild(shelf, rug);

    const fosterLabel = this.label(this.t("stage.fosterRoom"), 8, C.green, "700");
    fosterLabel.x = 772;
    fosterLabel.y = 560;
    fosterLabel.style.letterSpacing = 2;
    const benchLabel = this.label(this.t("stage.corridorLabel"), 8, C.red, "700");
    benchLabel.x = BENCH.x + 6;
    benchLabel.y = BENCH.y - 22;
    benchLabel.style.letterSpacing = 2;
    const smallLabel = this.label(this.t("stage.smallAnimals"), 8, C.inkSoft, "700");
    smallLabel.x = SMALL.x;
    smallLabel.y = SMALL.y - 24;
    smallLabel.style.letterSpacing = 2;
    this.layers.room.addChild(title, sub, dogs, cats, fosterLabel, benchLabel, smallLabel);
  }

  private drawNight() {
    this.nightLayer.rect(0, 0, W, H).fill(0x2b3a4a);
    this.nightLayer.alpha = 0;
    this.lampGlow.circle(640, 40, 110).fill(C.amber, 0.1);
    this.lampGlow.circle(640, 40, 60).fill(C.amber, 0.11);
  }

  private updateLighting(day: number, maxDays: number, phase: string) {
    const progress = (day - 1) / Math.max(1, maxDays - 1);
    const evening = phase === "night" ? 0.08 : 0;
    this.nightLayer.alpha = 0.03 + progress * 0.08 + evening;
    this.beam.alpha = 0.28 + progress * 0.12;
    this.lampGlow.alpha = 0.35 + progress * 0.45;
  }

  private playEvents(vm: GameViewModel, events: ViewEvent[]) {
    for (const event of events) {
      if (event.kind === "outbreak") this.flash(C.red, 0.22);
      if (event.kind === "adopted" && event.animalId) {
        const placement = this.placements.get(event.animalId);
        if (placement) this.spawnHeart(placement.x, placement.y);
      }
      if (event.kind === "dayEnded") this.flash(C.amber, 0.06);
    }
  }

  private flash(color: number, alpha: number) {
    const flash = new Graphics();
    flash.eventMode = "none";
    flash.rect(0, 0, W, H).fill(color);
    flash.alpha = alpha;
    this.layers.fx.addChild(flash);
    this.tweens.push({
      obj: flash,
      from: { x: 0, y: 0, alpha, scale: 1 },
      to: { x: 0, y: 0, alpha: 0, scale: 1 },
      t: 0,
      dur: 420,
      onDone: () => flash.destroy(),
    });
  }

  private spawnHeart(x: number, y: number) {
    const heart = new Graphics();
    heart.eventMode = "none";
    heart.circle(-4, -2, 5).fill(C.rust);
    heart.circle(4, -2, 5).fill(C.rust);
    heart.poly([-9, 0, 9, 0, 0, 9]).fill(C.rust);
    heart.x = x;
    heart.y = y - 20;
    heart.alpha = 0.9;
    this.layers.fx.addChild(heart);
    this.tweens.push({
      obj: heart,
      from: { x, y: y - 20, alpha: 0.9, scale: 0.8 },
      to: { x, y: y - 52, alpha: 0, scale: 1.15 },
      t: 0,
      dur: 850,
      onDone: () => heart.destroy(),
    });
  }

  private tick(dt: number) {
    const now = performance.now();
    for (const [id, sprite] of this.animalSprites) {
      const placement = this.placements.get(id);
      sprite.setMoodOffset(now, placement?.stress ?? 0);
    }
    this.beam.alpha += Math.sin(now * 0.0004) * 0.002;
    for (const tween of [...this.tweens]) {
      tween.t += dt;
      const k = Math.min(1, tween.t / tween.dur);
      const e = 1 - (1 - k) ** 3;
      const o = tween.obj;
      o.x = tween.from.x + (tween.to.x - tween.from.x) * e;
      o.y = tween.from.y + (tween.to.y - tween.from.y) * e;
      o.alpha = tween.from.alpha + (tween.to.alpha - tween.from.alpha) * e;
      const s = tween.from.scale + (tween.to.scale - tween.from.scale) * e;
      o.scale.set(s);
      if (k >= 1) {
        this.tweens = this.tweens.filter((t) => t !== tween);
        tween.onDone?.();
      }
    }
  }

  private tweenTo(sprite: PaperAnimal, placement: Placement, dur: number) {
    this.tweens = this.tweens.filter((t) => t.obj !== sprite);
    this.tweens.push({
      obj: sprite,
      from: { x: sprite.x, y: sprite.y, alpha: sprite.alpha, scale: sprite.scale.x },
      to: { x: placement.x, y: placement.y, alpha: 1, scale: placement.scale },
      t: 0,
      dur,
    });
  }

  private tweenToExit(sprite: PaperAnimal, onDone: () => void) {
    this.tweens = this.tweens.filter((t) => t.obj !== sprite);
    this.tweens.push({
      obj: sprite,
      from: { x: sprite.x, y: sprite.y, alpha: sprite.alpha, scale: sprite.scale.x },
      to: { x: sprite.x, y: sprite.y - 26, alpha: 0, scale: sprite.scale.x * 0.9 },
      t: 0,
      dur: 380,
      onDone,
    });
  }

  private label(text: string, size: number, color: number, weight: "400" | "500" | "600" | "700" = "500"): Text {
    return new Text({
      text,
      style: {
        fontFamily: FONT_SANS,
        fontSize: size,
        fontWeight: weight,
        fill: color,
      },
    });
  }
}

export { FONT_SERIF, FONT_SANS };
