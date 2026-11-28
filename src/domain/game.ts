import type {
  ActionId,
  AdopterVM,
  AgeGroup,
  LocalizedValue,
  MatchPreview,
  MessageRef,
  Outcome,
  PlayerIntent,
  Species,
} from "../contracts";
import type {
  Adopter,
  Animal,
  CalibrationData,
  DayReport,
  FinalReport,
  GameState,
  Kennel,
  LogEntry,
  Scenario,
  Stats,
} from "./types";
import { hazard, profileFor, sampleIntake } from "./calibration";
import { makeAdopter, makeAnimal } from "./content";
import { makeRng, type Rng } from "./rng";

const ACTIVE = new Set(["kennel", "floor", "foster", "medical", "overflow"]);
const AGE_ORDER: AgeGroup[] = ["baby", "young", "adult", "senior"];

export interface Context {
  calibration: CalibrationData;
}

export function emptyStats(): Stats {
  return {
    intakes: 0,
    adopted: 0,
    transferred: 0,
    rto: 0,
    euthanized: 0,
    died: 0,
    welfareIncidents: 0,
    spend: 0,
  };
}

export function makeKennels(scenario: Scenario): Kennel[] {
  const kennels: Kennel[] = [];
  for (let i = 1; i <= scenario.dogKennels; i += 1) {
    kennels.push({ id: `dog-${i}`, kind: "dog", label: `D${i}`, animalId: null });
  }
  for (let i = 1; i <= scenario.catKennels; i += 1) {
    kennels.push({ id: `cat-${i}`, kind: "cat", label: `C${i}`, animalId: null });
  }
  for (let i = 1; i <= scenario.smallKennels; i += 1) {
    kennels.push({ id: `small-${i}`, kind: "small", label: `S${i}`, animalId: null });
  }
  return kennels;
}

function kennelKindFor(species: Species): Kennel["kind"] {
  if (species === "dog") return "dog";
  if (species === "cat") return "cat";
  return "small";
}

function makeFosters(scenario: Scenario) {
  return scenario.fosterSlots.map((s) => ({ ...s, animalId: null as string | null }));
}

export function animalById(state: GameState, id: string | null | undefined): Animal | undefined {
  if (!id) return undefined;
  return state.animals.find((a) => a.id === id);
}

export function activeAnimals(state: GameState): Animal[] {
  return state.animals.filter((a) => ACTIVE.has(a.status));
}

export function isActive(animal: Animal | undefined): animal is Animal {
  return !!animal && ACTIVE.has(animal.status);
}

export function capacityOf(state: GameState): number {
  return state.kennels.length;
}

export function occupiedOf(state: GameState): number {
  return state.kennels.filter((k) => k.animalId).length;
}

export function densityOf(state: GameState): number {
  return capacityOf(state) ? occupiedOf(state) / capacityOf(state) : 0;
}

let runCounter = 0;

export function createRunId(seed: number): string {
  runCounter += 1;
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2);
  return `${seed}-${runCounter}-${random}`;
}

function log(
  state: GameState,
  key: string,
  params: Record<string, string | number> = {},
  tone: LogEntry["tone"] = "neutral"
) {
  state.log.push({
    id: `${state.runId}-${state.day}-${state.log.length}`,
    day: state.day,
    message: { key, params },
    tone,
  });
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}

function emit(state: GameState, event: GameState["events"][number]) {
  state.events.push(event);
}

function spend(state: GameState, amount: number) {
  state.budget = Math.max(0, state.budget - amount);
  state.stats.spend += amount;
  state.today.spend += amount;
}

function useAction(state: GameState): boolean {
  if (state.actionsLeft <= 0) return false;
  state.actionsLeft -= 1;
  return true;
}

function clearSlot(state: GameState, animal: Animal) {
  if (!animal.slotId) return;
  for (const k of state.kennels) {
    if (k.animalId === animal.id) k.animalId = null;
  }
  for (const f of state.fosters) {
    if (f.animalId === animal.id) f.animalId = null;
  }
  animal.slotId = null;
}

function placeInKennel(state: GameState, animal: Animal) {
  const kind = kennelKindFor(animal.species);
  const free = state.kennels.find((k) => k.kind === kind && !k.animalId);
  if (free) {
    free.animalId = animal.id;
    animal.slotId = free.id;
    animal.status = "kennel";
    return true;
  }
  animal.slotId = null;
  animal.status = "overflow";
  animal.stress = Math.min(100, animal.stress + 12);
  return false;
}

function fosterCompatible(kind: "bottle" | "dog" | "quiet", animal: Animal): boolean {
  if (kind === "bottle") return animal.condition === "neonatal" || animal.age === "baby";
  if (kind === "dog") return animal.species === "dog";
  return animal.species !== "dog" || animal.age === "senior";
}

function canAct(state: GameState, animal: Animal | undefined): animal is Animal {
  return isActive(animal) && state.phase === "day";
}

function isCrisis(animal: Animal): boolean {
  return ["injured", "sick", "aged", "behavior"].includes(animal.condition) || animal.stress >= 85;
}

function actionBlocked(state: GameState, animal: Animal | undefined, ap: number, cost: number): string | undefined {
  if (!animal) return "reason.select";
  if (!ACTIVE.has(animal.status)) return "reason.out";
  if (state.phase !== "day") return "reason.dayOver";
  if (ap > 0 && state.actionsLeft <= 0) return "reason.noActions";
  if (cost > state.budget) return "reason.budget";
  return undefined;
}

export function createGame(
  seed: number,
  scenario: Scenario,
  cal: CalibrationData
): GameState {
  const rng = makeRng(seed, 0);
  const state: GameState = {
    runId: createRunId(seed),
    seed,
    rngCounter: 0,
    revision: 0,
    day: 1,
    maxDays: scenario.days,
    phase: "day",
    budget: scenario.startBudget,
    morale: scenario.startMorale,
    actionsLeft: scenario.actionsPerDay,
    actionsMax: scenario.actionsPerDay,
    animals: [],
    kennels: makeKennels(scenario),
    fosters: makeFosters(scenario),
    adopters: [],
    selectedId: null,
    log: [],
    stats: emptyStats(),
    today: emptyStats(),
    history: [],
    report: null,
    finalReport: null,
    densityStreak: 0,
    events: [],
    scenario,
  };
  log(state, "log.dayOpen", { dayIndex: 0 }, "info");
  addIntakes(state, cal, rng);
  addAdopters(state, rng);
  state.rngCounter = rng.counter;
  state.revision = 1;
  return state;
}

function addIntakes(state: GameState, cal: CalibrationData, rng: Rng) {
  const [min, max] = state.scenario.intake;
  const surge = state.day >= 4 && state.day <= 5 ? 1 : 0;
  const count = min + rng.int(max - min + 1) + surge;
  const used = new Set(state.animals.filter((a) => ACTIVE.has(a.status)).map((a) => a.name));
  for (let i = 0; i < count; i += 1) {
    const sample = sampleIntake(cal, rng);
    const animal = makeAnimal(sample, rng, state.day, i, used);
    placeInKennel(state, animal);
    state.animals.push(animal);
    state.stats.intakes += 1;
    state.today.intakes += 1;
    emit(state, { type: "intake", animalId: animal.id });
    if (animal.status === "overflow") {
      log(state, "log.corridorNoKennel", { animal: animal.name }, "bad");
      const overflowCount = state.animals.filter((a) => a.status === "overflow").length;
      if (overflowCount === state.scenario.corridorCapacity + 1) {
        log(state, "log.corridorOver", {}, "bad");
      }
    }
  }
}

function addAdopters(state: GameState, rng: Rng) {
  const [min, max] = state.scenario.adopters;
  const bonus = state.day >= 4 ? 1 : 0;
  const count = min + rng.int(max - min + 1) + bonus;
  const used = new Set(state.adopters.map((a) => a.name));
  for (let i = 0; i < count; i += 1) {
    state.adopters.push(makeAdopter(rng, state.day, used));
  }
}

export function matchPreview(
  state: GameState,
  adopter: Adopter,
  animal: Animal
): MatchPreview | null {
  if (adopter.species !== animal.species) return null;
  if (!ACTIVE.has(animal.status)) return null;
  if (animal.status === "medical") {
    return { score: 0.05, label: "long", reasons: ["match.reason.clinic"] };
  }
  const reasons: string[] = [];
  let score = 0.28;
  reasons.push("match.reason.species");

  if (adopter.age === "any") {
    score += 0.06;
  } else if (adopter.age === animal.age) {
    score += 0.24;
    reasons.push("match.reason.age");
  } else {
    const diff = Math.abs(AGE_ORDER.indexOf(adopter.age) - AGE_ORDER.indexOf(animal.age));
    if (diff === 1) {
      score += 0.06;
      reasons.push("match.reason.ageClose");
    } else {
      reasons.push("match.reason.ageNo");
    }
  }

  if (adopter.breed !== "any") {
    if (adopter.breed === animal.breed) {
      score += 0.12;
      reasons.push("match.reason.breed");
    } else {
      reasons.push("match.reason.breedNo");
    }
  }
  if (adopter.color !== "any") {
    if (adopter.color === animal.color) {
      score += 0.1;
      reasons.push("match.reason.colour");
    } else {
      reasons.push("match.reason.colourNo");
    }
  }

  if (animal.status === "floor") {
    score += 0.1;
    reasons.push("match.reason.floor");
  }
  if (animal.status === "foster") {
    score += 0.06;
    reasons.push("match.reason.foster");
  }
  if (animal.bioDays > 0) {
    score += 0.12;
    reasons.push("match.reason.bio");
  }

  score -= (animal.stress / 100) * 0.14;
  if (animal.stress > 70) reasons.push("match.reason.stress");
  if (animal.condition === "injured" || animal.condition === "sick") {
    score -= 0.06;
    reasons.push("match.reason.medical");
  }
  if (animal.age === "senior") {
    score -= 0.05;
    reasons.push("match.reason.senior");
  }
  if (animal.condition === "behavior") {
    score -= 0.08;
    reasons.push("match.reason.behaviour");
  }
  if (animal.breed === "pit" && adopter.breed === "any") {
    score -= 0.04;
  }
  if (animal.species === "cat" && animal.color === "black" && adopter.color === "any") {
    score -= 0.03;
  }

  score *= animal.adoptionBoost;
  score = Math.max(0.03, Math.min(0.95, score));
  const label = score >= 0.62 ? "strong" : score >= 0.38 ? "possible" : "long";
  return { score, label, reasons };
}

function applyOutcome(
  state: GameState,
  animal: Animal,
  outcome: "adopted" | "transferred" | "rto" | "euthanized" | "died"
) {
  clearSlot(state, animal);
  animal.status = outcome;
  animal.outcomeDay = state.day;
  state.today[outcome] += 1;
  state.stats[outcome] += 1;
  emit(state, { type: outcome, animalId: animal.id });
}

export function reduce(state: GameState, intent: PlayerIntent, ctx: Context): GameState {
  if (intent.type === "endDay" || intent.type === "nextDay") {
    return intent.type === "endDay" ? endDay(state, ctx) : nextDay(state, ctx);
  }

  const next = structuredClone(state);
  next.events = [];
  const rng = makeRng(next.seed, next.rngCounter);
  const animal = animalById(next, "id" in intent ? intent.id : next.selectedId);

  switch (intent.type) {
    case "select": {
      next.selectedId = intent.id;
      break;
    }
    case "placeFloor": {
      if (canAct(next, animal) && animal.status === "kennel") {
        animal.status = "floor";
        animal.stress = Math.max(0, animal.stress - 4);
        log(next, "log.floor", { animal: animal.name }, "good");
        emit(next, { type: "action", animalId: animal.id });
      }
      break;
    }
    case "foster": {
      if (!canAct(next, animal)) break;
      if (animal.status === "medical" || animal.status === "foster") break;
      const slot = next.fosters.find((f) => f.id === intent.slotId);
      if (!slot || slot.animalId) break;
      if (!fosterCompatible(slot.kind, animal)) break;
      if (!useAction(next)) break;
      clearSlot(next, animal);
      slot.animalId = animal.id;
      animal.slotId = slot.id;
      animal.status = "foster";
      animal.stress = Math.max(0, animal.stress - 25);
      log(next, "log.foster", { animal: animal.name, slotKind: slot.kind }, "good");
      emit(next, { type: "action", animalId: animal.id });
      break;
    }
    case "medical": {
      if (!canAct(next, animal)) break;
      if (animal.status === "foster") break;
      if (actionBlocked(next, animal, 1, 120)) break;
      spend(next, 120);
      useAction(next);
      animal.status = "medical";
      animal.medicalDays = 2;
      animal.stress = Math.max(0, animal.stress - 12);
      animal.adoptionBoost *= 1.2;
      log(next, "log.clinic", { animal: animal.name }, "info");
      emit(next, { type: "action", animalId: animal.id });
      break;
    }
    case "transfer": {
      if (!canAct(next, animal)) break;
      if (actionBlocked(next, animal, 1, 75)) break;
      spend(next, 75);
      useAction(next);
      applyOutcome(next, animal, "transferred");
      log(next, "log.transfer", { animal: animal.name }, "good");
      break;
    }
    case "refreshBio": {
      if (!canAct(next, animal)) break;
      if (actionBlocked(next, animal, 1, 40)) break;
      spend(next, 40);
      useAction(next);
      animal.bioDays = 3;
      animal.stress = Math.max(0, animal.stress - 3);
      log(next, "log.bio", { animal: animal.name }, "good");
      emit(next, { type: "action", animalId: animal.id });
      break;
    }
    case "euthanize": {
      if (!canAct(next, animal)) break;
      if (!isCrisis(animal)) break;
      if (actionBlocked(next, animal, 1, 0)) break;
      useAction(next);
      applyOutcome(next, animal, "euthanized");
      next.morale = Math.max(0, next.morale - 15);
      log(next, "log.euthanised", { animal: animal.name }, "bad");
      break;
    }
    case "serveAdopter": {
      if (next.phase !== "day") break;
      const adopter = next.adopters.find((a) => a.id === intent.adopterId);
      const target = animalById(next, intent.animalId);
      if (!adopter || !target) break;
      const preview = matchPreview(next, adopter, target);
      if (!preview) break;
      next.adopters = next.adopters.filter((a) => a.id !== adopter.id);
      if (rng.chance(preview.score)) {
        applyOutcome(next, target, "adopted");
        next.morale = Math.min(100, next.morale + 3);
        log(next, "log.adopted", { animal: target.name, adopter: adopter.name }, "good");
      } else {
        next.morale = Math.max(0, next.morale - 1);
        log(next, "log.matchFailed", { adopter: adopter.name, animal: target.name }, "neutral");
        emit(next, { type: "matchFailed", animalId: target.id });
      }
      break;
    }
    default:
      break;
  }

  next.rngCounter = rng.counter;
  next.revision = state.revision + 1;
  return next;
}

function endDay(state: GameState, ctx: Context): GameState {
  if (state.phase !== "day") return state;
  const next = structuredClone(state);
  next.events = [];
  const rng = makeRng(next.seed, next.rngCounter);

  spend(next, next.scenario.dailyBurn);
  const occupancy = densityOf(next);
  const overCorridor =
    next.animals.filter((a) => a.status === "overflow").length > next.scenario.corridorCapacity;

  for (const animal of next.animals) {
    animal.isNew = false;
    if (!ACTIVE.has(animal.status)) continue;
    const profile = profileFor(ctx.calibration, animal);

    if (animal.medicalDays > 0) {
      animal.medicalDays -= 1;
      if (animal.medicalDays === 0) {
        if (animal.condition === "injured" || animal.condition === "sick") animal.condition = "normal";
        animal.stress = Math.max(0, animal.stress - 8);
        if (animal.status === "medical") {
          animal.status = animal.slotId ? "kennel" : "overflow";
        }
      }
    }
    if (animal.bioDays > 0) animal.bioDays -= 1;

    if (animal.status === "overflow") {
      animal.stress += overCorridor ? 14 : 10;
    } else if (animal.status === "foster") {
      animal.stress -= 4;
    } else if (animal.status === "medical") {
      animal.stress -= 6;
    } else {
      animal.stress += 5 + (occupancy > 0.8 ? 3 : 0);
    }
    animal.stress = Math.max(0, Math.min(100, animal.stress));

    if (animal.stress >= 85) {
      next.stats.welfareIncidents += 1;
      animal.adoptionBoost *= 0.92;
      log(next, "log.deteriorating", { animal: animal.name }, "bad");
    }

    if (animal.status !== "medical") {
      const walkIn =
        animal.status === "floor" ? 0.14 : animal.status === "foster" ? 0.09 : 0.04;
      const bioLift = animal.bioDays > 0 ? 1.15 : 1;
      if (rng.chance(walkIn * animal.adoptionBoost * bioLift)) {
        applyOutcome(next, animal, "adopted");
        next.morale = Math.min(100, next.morale + 2);
        log(next, "log.walkIn", { animal: animal.name }, "good");
      }
    }

    if (ACTIVE.has(animal.status) && animal.status !== "medical") {
      if (animal.intake === "stray" || animal.intake === "assist") {
        if (rng.chance(hazard(profile, "rto", animal.daysInShelter) * 0.9)) {
          applyOutcome(next, animal, "rto");
          log(next, "log.rto", { animal: animal.name }, "good");
        }
      }
      if (ACTIVE.has(animal.status) && rng.chance(hazard(profile, "transfer", animal.daysInShelter) * 0.55)) {
        applyOutcome(next, animal, "transferred");
        log(next, "log.overnightTransfer", { animal: animal.name }, "good");
      }
      if (
        ACTIVE.has(animal.status) &&
        ["injured", "sick", "aged", "behavior"].includes(animal.condition) &&
        rng.chance(hazard(profile, "euthanasia", animal.daysInShelter) * 0.5)
      ) {
        applyOutcome(next, animal, "euthanized");
        next.morale = Math.max(0, next.morale - 6);
        log(next, "log.healthDeclined", { animal: animal.name }, "bad");
      }
      if (ACTIVE.has(animal.status) && rng.chance(hazard(profile, "died", animal.daysInShelter) * 0.25)) {
        applyOutcome(next, animal, "died");
        log(next, "log.died", { animal: animal.name }, "bad");
      }
    }

    animal.daysInShelter += 1;
  }

  if (occupancy >= 0.9) next.densityStreak += 1;
  else next.densityStreak = 0;

  if (next.densityStreak >= 2) {
    const candidates = next.animals.filter((a) => a.status === "kennel" || a.status === "floor");
    const chosen = rng.shuffle(candidates).slice(0, 2);
    for (const animal of chosen) {
      animal.condition = "sick";
      animal.stress = Math.min(100, animal.stress + 15);
    }
    next.budget = Math.max(0, next.budget - 100);
    next.stats.spend += 100;
    next.today.spend += 100;
    next.morale = Math.max(0, next.morale - 8);
    next.densityStreak = 0;
    log(next, "log.outbreak", {}, "bad");
    emit(next, { type: "outbreak" });
  }

  if (next.adopters.length) {
    log(next, next.adopters.length === 1 ? "log.adoptersLeft.one" : "log.adoptersLeft.other", { count: next.adopters.length }, "neutral");
    next.adopters = [];
  }

  next.history.push({
    day: next.day,
    intakes: next.today.intakes,
    adopted: next.today.adopted,
    transferred: next.today.transferred,
    rto: next.today.rto,
    euthanized: next.today.euthanized,
    died: next.today.died,
    welfare: next.today.welfareIncidents,
    spend: next.today.spend,
  });
  next.report = buildDayReport(next, ctx);
  emit(next, { type: "dayEnded", day: next.day });
  next.phase = "night";
  next.rngCounter = rng.counter;
  next.revision = state.revision + 1;

  if (next.day >= next.maxDays) {
    next.finalReport = buildFinalReport(next, ctx);
    next.phase = "report";
    next.report = null;
  }
  return next;
}

function nextDay(state: GameState, ctx: Context): GameState {
  if (state.day >= state.maxDays) {
    const next = structuredClone(state);
    next.phase = "report";
    next.finalReport = next.finalReport ?? buildFinalReport(next, ctx);
    next.revision = state.revision + 1;
    return next;
  }
  const next = structuredClone(state);
  next.events = [];
  next.day += 1;
  next.phase = "day";
  next.report = null;
  next.today = emptyStats();
  next.actionsMax = next.scenario.actionsPerDay;
  next.actionsLeft = next.morale < 30 ? 1 : next.actionsMax;
  next.selectedId = null;
  const rng = makeRng(next.seed, next.rngCounter);
  log(next, "log.doorsOpen", { dayIndex: (next.day - 1) % next.scenario.dayNames.length }, "info");
  addIntakes(next, ctx.calibration, rng);
  addAdopters(next, rng);
  next.rngCounter = rng.counter;
  next.revision = state.revision + 1;
  return next;
}

function pct(n: number, d: number): string {
  return d ? `${Math.round((n / d) * 100)}%` : "—";
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function message(key: string, params?: Record<string, string | number>): MessageRef {
  return { key, params };
}

function dayHeadline(state: GameState): MessageRef {
  const out = state.today.adopted + state.today.transferred + state.today.rto;
  if (state.today.euthanized > 0) return message("report.headline.hardNight");
  if (state.animals.some((a) => a.status === "overflow")) return message("report.headline.corridorFull");
  if (out >= 3) return message("report.headline.goodDay");
  if (out === 2) return message("report.headline.twoOut");
  if (out === 1) {
    return message(
      state.today.adopted === 1 ? "report.headline.oneAdopted" : "report.headline.oneOut"
    );
  }
  return message("report.headline.none");
}

function buildDayReport(state: GameState, ctx: Context): DayReport {
  const out = state.today.adopted + state.today.transferred + state.today.rto;
  const notes: MessageRef[] = [];
  const todays = state.log.filter((l) => l.day === state.day);
  for (const entry of todays.filter((l) => l.tone === "good").slice(-2)) notes.push(entry.message);
  for (const entry of todays.filter((l) => l.tone === "bad").slice(-2)) notes.push(entry.message);
  const occupancy = Math.round(densityOf(state) * 100);
  const realNotes: Record<number, string> = {
    1: "report.realNote.1",
    3: "report.realNote.3",
    5: "report.realNote.5",
  };
  return {
    day: state.day,
    headline: dayHeadline(state),
    lines: [
      { label: "report.day.inToday", value: String(state.today.intakes) },
      { label: "report.day.movedOut", value: String(out), tone: out > 0 ? "good" : "neutral" },
      // Only surface reclaims on nights they happen; a permanent "0" line
      // reads like another score to manage.
      ...(state.today.rto > 0
        ? [{ label: "report.day.toOwner", value: String(state.today.rto), tone: "good" as const }]
        : []),
      { label: "report.day.euthanised", value: String(state.today.euthanized), tone: state.today.euthanized ? "bad" : "neutral" },
      { label: "report.day.kennels", value: `${occupiedOf(state)}/${capacityOf(state)}`, tone: occupancy >= 90 ? "bad" : "neutral" },
      { label: "report.day.budget", value: `$${Math.round(state.budget)}` },
      { label: "report.day.morale", value: `${Math.round(state.morale)}`, tone: state.morale < 30 ? "bad" : "neutral" },
    ],
    notes: notes.slice(0, 3),
    realNote: realNotes[state.day] ? message(realNotes[state.day]) : undefined,
    nextLabel: state.day >= state.maxDays ? "night.readWeek" : "night.nextDay",
  };
}

function buildFinalReport(state: GameState, ctx: Context): FinalReport {
  const s = state.stats;
  const moved = s.adopted + s.transferred + s.rto;
  const leftLos = state.animals
    .filter(
      (a) =>
        a.outcomeDay != null &&
        ["adopted", "transferred", "rto", "euthanized", "died"].includes(a.status)
    )
    .map((a) => a.outcomeDay! - a.dayIn);
  const ourLos = leftLos.length ? median(leftLos) : null;
  const ourAdoption = s.intakes ? (s.adopted / s.intakes) * 100 : 0;
  const cal = ctx.calibration.stats;
  const losText = (value: number | null): LocalizedValue =>
    value == null
      ? "—"
      : value === 0
        ? message("report.final.sameDay")
        : message(
            value === 1 ? "report.final.dayCount.one" : "report.final.dayCount.other",
            { n: value }
          );
  return {
    headline: message("report.final.headline"),
    deck: message("report.final.deck", { moved, intakes: s.intakes }),
    lines: [
      { label: "report.final.intakes", value: String(s.intakes) },
      { label: "report.final.adopted", value: String(s.adopted) },
      { label: "report.final.transferred", value: String(s.transferred) },
      { label: "report.final.returned", value: String(s.rto) },
      { label: "report.final.euthanised", value: String(s.euthanized) },
      { label: "report.final.welfare", value: String(s.welfareIncidents) },
      { label: "report.final.medianStay", value: losText(ourLos) },
      { label: "report.final.budget", value: `$${Math.round(state.budget)}` },
    ],
    comparisons: [
      {
        label: "report.final.adoptionRate",
        you: `${Math.round(ourAdoption)}%`,
        real: `${Math.round(cal.global.adoption * 100)}%`,
      },
      {
        label: "report.final.medianCompare",
        you: losText(ourLos),
        real: message("report.final.dayCount.other", { n: cal.los7Median }),
      },
      {
        label: "report.final.euthanasia",
        you: pct(s.euthanized, s.intakes),
        real: `${Math.round(cal.global.euthanasia * 100)}%`,
      },
    ],
    caveat: message("report.final.caveat", { days: cal.dogLos }),
    sources: [
      { label: "report.source.source", value: "Austin Animal Center, via data.austintexas.gov" },
      { label: "report.source.window", value: ctx.calibration.meta.window },
      {
        label: "report.source.records",
        value: message("report.source.intakes", { n: ctx.calibration.meta.intakeRows }),
      },
      {
        label: "report.source.matched",
        value: message("report.source.matchedValue", {
          n: ctx.calibration.meta.matched,
          pct: Math.round(ctx.calibration.meta.matchRate * 100),
        }),
      },
      { label: "report.source.method", value: message("report.source.methodValue") },
    ],
    archiveStats: [
      { label: "archive.dogAdoption", value: cal.dogAdoption },
      { label: "archive.catAdoption", value: cal.catAdoption },
      { label: "archive.dogLos", value: message("report.final.dayCount.other", { n: cal.dogLos }) },
      { label: "archive.catLos", value: message("report.final.dayCount.other", { n: cal.catLos }) },
      { label: "archive.pitType", value: `${cal.pitAdoption} · ${cal.pitLos}` },
      { label: "archive.blackCat", value: cal.blackCatAdoption },
      { label: "archive.surrender", value: cal.surrenderAdoption },
      { label: "archive.stray", value: cal.strayAdoption },
      { label: "archive.neonatal", value: cal.neonatalTransfer },
      { label: "archive.dailyMedian", value: String(cal.dailyMedian) },
    ],
    cta: { label: "scenario.cta", url: state.scenario.cta.url },
  };
}

export function adopterVm(adopter: Adopter): AdopterVM {
  return { ...adopter };
}

export function actionAvailability(
  state: GameState,
  animal: Animal | undefined
): Array<{ id: ActionId; disabled: boolean; reason?: string }> {
  const list: Array<{ id: ActionId; disabled: boolean; reason?: string }> = [];
  const base = (ap: number, cost: number) => actionBlocked(state, animal, ap, cost);
  for (const id of ["floor", "foster", "medical", "transfer", "bio", "euthanize"] as ActionId[]) {
    let reason: string | undefined;
    if (id === "floor") reason = base(0, 0) ?? (animal?.status !== "kennel" ? "reason.kennelOnly" : undefined);
    if (id === "foster") {
      reason = base(1, 0);
      if (!reason && animal?.status === "medical") reason = "reason.inClinic";
      if (!reason && animal?.status === "foster") reason = "reason.alreadyFoster";
      if (!reason && animal) {
        const free = state.fosters.find((f) => !f.animalId && fosterCompatible(f.kind, animal));
        if (!free) reason = "reason.noFoster";
      }
    }
    if (id === "medical") {
      reason = base(1, 120);
      if (!reason && animal?.status === "foster") reason = "reason.inFoster";
      if (!reason && animal?.status === "medical") reason = "reason.alreadyClinic";
    }
    if (id === "transfer") reason = base(1, 75);
    if (id === "bio") reason = base(1, 40);
    if (id === "euthanize") {
      reason = base(1, 0);
      if (!reason && animal && !isCrisis(animal)) reason = "reason.crisisOnly";
    }
    list.push({ id, disabled: !!reason, reason });
  }
  return list;
}

export function fosterOptions(state: GameState, animal: Animal) {
  return state.fosters.map((slot) => ({
    id: slot.id,
    label: slot.label,
    occupied: !!slot.animalId,
    compatible: !slot.animalId && fosterCompatible(slot.kind, animal),
  }));
}

export function outcomeCounts(state: GameState): Record<Outcome, number> {
  const counts: Record<Outcome, number> = {
    adoption: 0,
    transfer: 0,
    rto: 0,
    euthanasia: 0,
    died: 0,
    other: 0,
  };
  for (const a of state.animals) {
    if (a.status === "adopted") counts.adoption += 1;
    if (a.status === "transferred") counts.transfer += 1;
    if (a.status === "rto") counts.rto += 1;
    if (a.status === "euthanized") counts.euthanasia += 1;
    if (a.status === "died") counts.died += 1;
  }
  return counts;
}
