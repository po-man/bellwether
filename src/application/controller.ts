import type {
  GameViewModel,
  MatchPreview,
  PlayerIntent,
} from "../contracts";
import { createGame, createRunId, matchPreview, reduce } from "../domain/game";
import type { CalibrationData, GameState, Scenario } from "../domain/types";
import { toViewModel } from "./selectors";
import {
  detectLocale,
  localizeLogMessage,
  translate,
  type Locale,
  type MessageKey,
} from "../i18n";
import { Store } from "./store";
import {
  browserClock,
  browserStorage,
  noopAnalytics,
  type AnalyticsPort,
  type ClockPort,
  type StoragePort,
} from "./ports";

const SAVE_KEY = "bellwether.save.v2";
const SAVE_VERSION = 3;

interface SaveEnvelope {
  version: number;
  scenarioId: string;
  savedAt: number;
  state: GameState;
}

export interface GameControllerOptions {
  calibration: CalibrationData;
  scenario: Scenario;
  seed?: number;
  storage?: StoragePort;
  analytics?: AnalyticsPort;
  clock?: ClockPort;
}

/**
 * The application layer. Owns the domain state, translates intents, persists,
 * and publishes a view model. The view never touches GameState.
 */
export class GameController {
  readonly store: Store<GameViewModel>;
  private state: GameState;
  private readonly calibration: CalibrationData;
  private readonly scenario: Scenario;
  private readonly storage: StoragePort;
  private readonly analytics: AnalyticsPort;
  private readonly clock: ClockPort;
  private locale: Locale;

  constructor(options: GameControllerOptions) {
    this.calibration = options.calibration;
    this.scenario = options.scenario;
    this.storage = options.storage ?? browserStorage;
    this.analytics = options.analytics ?? noopAnalytics;
    this.clock = options.clock ?? browserClock;
    this.locale = detectLocale();

    // An explicit ?seed= is a deliberate request to start that week. It must
    // win over localStorage, otherwise sharing a seed link does nothing when
    // the browser already has a save.
    const explicitSeed = options.seed;
    const restored = explicitSeed === undefined ? this.load() : null;
    if (explicitSeed !== undefined) this.storage.remove(SAVE_KEY);
    this.state =
      restored ??
      createGame(explicitSeed ?? randomSeed(), this.scenario, this.calibration);
    this.store = new Store(toViewModel(this.state, this.calibration, this.locale));
    if (restored) this.analytics.event("resume", { day: this.state.day });
    else this.persist();
  }

  dispatch = (intent: PlayerIntent): void => {
    if (intent.type === "newGame") {
      this.newGame(intent.seed);
      return;
    }
    const before = this.state.day;
    this.state = reduce(this.state, intent, { calibration: this.calibration });
    if (this.state.day !== before) this.analytics.event("day", { day: this.state.day });
    if (intent.type === "endDay") this.analytics.event("end_day", { day: this.state.day });
    this.persist();
    this.emit();
  };

  previewMatch = (adopterId: string, animalId: string): MatchPreview | null => {
    const adopter = this.state.adopters.find((a) => a.id === adopterId);
    const animal = this.state.animals.find((a) => a.id === animalId);
    if (!adopter || !animal) return null;
    const preview = matchPreview(this.state, adopter, animal);
    if (!preview) return null;
    return {
      ...preview,
      reasons: preview.reasons.map((reason) =>
        translate(this.locale, reason as MessageKey)
      ),
    };
  };

  serveAdopter = (adopterId: string, animalId: string): { success: boolean; text: string } | null => {
    const adopter = this.state.adopters.find((a) => a.id === adopterId);
    const animal = this.state.animals.find((a) => a.id === animalId);
    if (!adopter || !animal) return null;
    this.dispatch({ type: "serveAdopter", adopterId, animalId });
    const after = this.state.animals.find((a) => a.id === animalId);
    const last = this.state.log[this.state.log.length - 1];
    const text = last ? localizeLogMessage(last.message, this.locale) : "";
    return { success: after?.status === "adopted", text };
  };

  newGame = (seed?: number): void => {
    const nextSeed = seed ?? randomSeed();
    this.state = createGame(nextSeed, this.scenario, this.calibration);
    this.storage.remove(SAVE_KEY);
    this.persist();
    this.analytics.event("new_game", { seed: nextSeed });
    this.emit();
  };

  shareUrl = (): string => {
    const url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    url.searchParams.set("seed", String(this.state.seed));
    return url.toString();
  };

  clearSave = (): void => {
    this.storage.remove(SAVE_KEY);
  };

  getLocale = (): Locale => this.locale;

  setLocale = (locale: Locale): void => {
    if (this.locale === locale) return;
    this.locale = locale;
    this.emit();
  };

  private emit() {
    this.store.setState(toViewModel(this.state, this.calibration, this.locale));
  }

  private persist() {
    const envelope: SaveEnvelope = {
      version: SAVE_VERSION,
      scenarioId: this.scenario.id,
      savedAt: this.clock.now(),
      state: { ...this.state, events: [] },
    };
    try {
      this.storage.set(SAVE_KEY, JSON.stringify(envelope));
    } catch {
      /* quota */
    }
  }

  private load(): GameState | null {
    const raw = this.storage.get(SAVE_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as SaveEnvelope;
      if (parsed.version !== SAVE_VERSION) return null;
      if (parsed.scenarioId !== this.scenario.id) return null;
      if (!parsed.state || !Array.isArray(parsed.state.animals)) return null;
      if (!Array.isArray(parsed.state.kennels)) return null;
      if (!Array.isArray(parsed.state.fosters)) return null;
      if (!Array.isArray(parsed.state.adopters)) return null;
      if (!Array.isArray(parsed.state.log)) return null;
      if (!Array.isArray(parsed.state.history)) return null;
      if (!parsed.state.scenario) return null;
      if (!Number.isFinite(parsed.state.scenario.corridorCapacity)) {
        // Older v2 saves predate the corridor capacity field.
        parsed.state.scenario.corridorCapacity = this.scenario.corridorCapacity;
      }
      if (parsed.state.revision < 1) return null;
      if (!parsed.state.runId) {
        // v3 saves predate run-scoped log ids. Keep the progress and rewrite
        // the ids so a new week cannot collide with the old Notebook rows.
        const runId = createRunId(parsed.state.seed);
        parsed.state.runId = runId;
        parsed.state.log = parsed.state.log.map((entry, index) => ({
          ...entry,
          id: `${runId}-${entry.day}-${index}`,
        }));
      }
      return parsed.state;
    } catch {
      return null;
    }
  }
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 2_000_000_000);
}

export function seedFromUrl(): number | undefined {
  if (typeof window === "undefined") return undefined;
  const value = new URLSearchParams(window.location.search).get("seed");
  if (!value) return undefined;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}
