import type {
  ActionId,
  AdopterVM,
  AgeGroup,
  MatchPreview,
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

function log(state: GameState, text: string, tone: LogEntry["tone"] = "neutral") {
  state.log.push({
    id: `${state.day}-${state.log.length}`,
    day: state.day,
    text,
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
  if (!animal) return "Select an animal";
  if (!ACTIVE.has(animal.status)) return "Already out of the shelter";
  if (state.phase !== "day") return "The day is over";
  if (ap > 0 && state.actionsLeft <= 0) return "No staff actions left";
  if (cost > state.budget) return "Not enough budget";
  return undefined;
}

export function createGame(
  seed: number,
  scenario: Scenario,
  cal: CalibrationData
): GameState {
  const rng = makeRng(seed, 0);
  const state: GameState = {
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
  log(state, `${scenario.dayNames[0]}. The north wing opens.`, "info");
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
      log(state, `${animal.name} is in the corridor. No kennel free.`, "bad");
      const overflowCount = state.animals.filter((a) => a.status === "overflow").length;
      if (overflowCount === state.scenario.corridorCapacity + 1) {
        log(state, "The corridor is over capacity.", "bad");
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
    return { score: 0.05, label: "long", reasons: ["In the clinic; not available today"] };
  }
  const reasons: string[] = [];
  let score = 0.28;
  reasons.push("Same species");

  if (adopter.age === "any") {
    score += 0.06;
  } else if (adopter.age === animal.age) {
    score += 0.24;
    reasons.push("The age they asked for");
  } else {
    const diff = Math.abs(AGE_ORDER.indexOf(adopter.age) - AGE_ORDER.indexOf(animal.age));
    if (diff === 1) {
      score += 0.06;
      reasons.push("Close to the age they asked for");
    } else {
      reasons.push("Not the age they asked for");
    }
  }

  if (adopter.breed !== "any") {
    if (adopter.breed === animal.breed) {
      score += 0.12;
      reasons.push("The kind of dog they wanted");
    } else {
      reasons.push("Not the breed they asked for");
    }
  }
  if (adopter.color !== "any") {
    if (adopter.color === animal.color) {
      score += 0.1;
      reasons.push("Exactly the colour they asked for");
    } else {
      reasons.push("Not the colour they asked for");
    }
  }

  if (animal.status === "floor") {
    score += 0.1;
    reasons.push("Already on the adoption floor");
  }
  if (animal.status === "foster") {
    score += 0.06;
    reasons.push("In a foster home, but adoptable");
  }
  if (animal.bioDays > 0) {
    score += 0.12;
    reasons.push("Fresh photos and bio");
  }

  score -= (animal.stress / 100) * 0.14;
  if (animal.stress > 70) reasons.push("Visibly stressed");
  if (animal.condition === "injured" || animal.condition === "sick") {
    score -= 0.06;
    reasons.push("Needs a medical follow-up");
  }
  if (animal.age === "senior") {
    score -= 0.05;
    reasons.push("Older animal");
  }
  if (animal.condition === "behavior") {
    score -= 0.08;
    reasons.push("Needs a behaviour plan");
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
        log(next, `${animal.name} is on the adoption floor.`, "good");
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
      log(next, `${animal.name} went to a foster home (${slot.label}).`, "good");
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
      log(next, `${animal.name} is in the clinic. A check and a quiet run.`, "info");
      emit(next, { type: "action", animalId: animal.id });
      break;
    }
    case "transfer": {
      if (!canAct(next, animal)) break;
      if (actionBlocked(next, animal, 1, 75)) break;
      spend(next, 75);
      useAction(next);
      applyOutcome(next, animal, "transferred");
      log(next, `${animal.name} transferred to a partner rescue.`, "good");
      break;
    }
    case "refreshBio": {
      if (!canAct(next, animal)) break;
      if (actionBlocked(next, animal, 1, 40)) break;
      spend(next, 40);
      useAction(next);
      animal.bioDays = 3;
      animal.stress = Math.max(0, animal.stress - 3);
      log(next, `New photos and a better bio for ${animal.name}.`, "good");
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
      log(next, `${animal.name} was euthanised. The staff take a long pause.`, "bad");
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
        log(next, `${target.name} went home with ${adopter.name}.`, "good");
      } else {
        next.morale = Math.max(0, next.morale - 1);
        log(next, `${adopter.name} met ${target.name}, but it wasn't the match.`, "neutral");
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
      log(next, `${animal.name} is deteriorating in the kennel.`, "bad");
    }

    if (animal.status !== "medical") {
      const walkIn =
        animal.status === "floor" ? 0.14 : animal.status === "foster" ? 0.09 : 0.04;
      const bioLift = animal.bioDays > 0 ? 1.15 : 1;
      if (rng.chance(walkIn * animal.adoptionBoost * bioLift)) {
        applyOutcome(next, animal, "adopted");
        next.morale = Math.min(100, next.morale + 2);
        log(next, `A walk-in adoption: ${animal.name} went home.`, "good");
      }
    }

    if (ACTIVE.has(animal.status) && animal.status !== "medical") {
      if (animal.intake === "stray" || animal.intake === "assist") {
        if (rng.chance(hazard(profile, "rto", animal.daysInShelter) * 0.9)) {
          applyOutcome(next, animal, "rto");
          log(next, `${animal.name}'s owner came forward.`, "good");
        }
      }
      if (ACTIVE.has(animal.status) && rng.chance(hazard(profile, "transfer", animal.daysInShelter) * 0.55)) {
        applyOutcome(next, animal, "transferred");
        log(next, `${animal.name} moved to a partner rescue.`, "good");
      }
      if (
        ACTIVE.has(animal.status) &&
        ["injured", "sick", "aged", "behavior"].includes(animal.condition) &&
        rng.chance(hazard(profile, "euthanasia", animal.daysInShelter) * 0.5)
      ) {
        applyOutcome(next, animal, "euthanized");
        next.morale = Math.max(0, next.morale - 6);
        log(next, `${animal.name}'s health declined. The vet made the call.`, "bad");
      }
      if (ACTIVE.has(animal.status) && rng.chance(hazard(profile, "died", animal.daysInShelter) * 0.25)) {
        applyOutcome(next, animal, "died");
        log(next, `${animal.name} died overnight.`, "bad");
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
    log(next, "A respiratory outbreak. Two kennels closed for cleaning.", "bad");
    emit(next, { type: "outbreak" });
  }

  if (next.adopters.length) {
    log(next, `${next.adopters.length} adopter${next.adopters.length === 1 ? "" : "s"} left without choosing.`, "neutral");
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
  log(next, `${next.scenario.dayNames[(next.day - 1) % next.scenario.dayNames.length]}. Doors open.`, "info");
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

function dayHeadline(state: GameState): string {
  const out = state.today.adopted + state.today.transferred + state.today.rto;
  if (state.today.euthanized > 0) return "A hard night on the north wing.";
  if (state.animals.some((a) => a.status === "overflow")) return "The corridor is full.";
  if (out >= 3) return "A good day for the front room.";
  if (out === 2) return "Two animals out. Two kennels free.";
  if (out === 1) {
    return state.today.adopted === 1 ? "One animal home. One kennel free." : "One animal out. One kennel free.";
  }
  return "Nobody left with a new name today.";
}

function buildDayReport(state: GameState, ctx: Context): DayReport {
  const out = state.today.adopted + state.today.transferred + state.today.rto;
  const notes: string[] = [];
  const todays = state.log.filter((l) => l.day === state.day);
  for (const entry of todays.filter((l) => l.tone === "good").slice(-2)) notes.push(entry.text);
  for (const entry of todays.filter((l) => l.tone === "bad").slice(-2)) notes.push(entry.text);
  const occupancy = Math.round(densityOf(state) * 100);
  const realNotes: Record<number, string> = {
    1: "In the 2024 records, a shelter like this took in a median of 30 animals a day. You are running one wing.",
    3: "Pit-type dogs waited a median of 13.9 days in 2024. Other dogs: 8.8 days.",
    5: "In the real data, owner surrenders were adopted at 76.5%; strays at 60.8%.",
  };
  return {
    day: state.day,
    headline: dayHeadline(state),
    lines: [
      { label: "In today", value: String(state.today.intakes) },
      { label: "Moved out", value: String(out), tone: out > 0 ? "good" : "neutral" },
      // Only surface reclaims on nights they happen; a permanent "0" line
      // reads like another score to manage.
      ...(state.today.rto > 0
        ? [{ label: "To owner", value: String(state.today.rto), tone: "good" as const }]
        : []),
      { label: "Euthanised", value: String(state.today.euthanized), tone: state.today.euthanized ? "bad" : "neutral" },
      { label: "Kennels", value: `${occupiedOf(state)}/${capacityOf(state)}`, tone: occupancy >= 90 ? "bad" : "neutral" },
      { label: "Budget", value: `$${Math.round(state.budget)}` },
      { label: "Morale", value: `${Math.round(state.morale)}`, tone: state.morale < 30 ? "bad" : "neutral" },
    ],
    notes: notes.slice(0, 3),
    realNote: realNotes[state.day],
    nextLabel: state.day >= state.maxDays ? "Read the week" : "Next day",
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
  const losText = (value: number | null) =>
    value == null
      ? "—"
      : value === 0
        ? "0 days (same day)"
        : `${value} ${value === 1 ? "day" : "days"}`;
  return {
    headline: "The week Bellwether had.",
    deck: `${moved} of ${s.intakes} animals moved out of the north wing. The arithmetic behind them is not fiction.`,
    lines: [
      { label: "Intakes", value: String(s.intakes) },
      { label: "Adopted", value: String(s.adopted) },
      { label: "Transferred", value: String(s.transferred) },
      { label: "Returned to owner", value: String(s.rto) },
      { label: "Euthanised", value: String(s.euthanized) },
      { label: "Welfare incidents", value: String(s.welfareIncidents) },
      { label: "Median stay (left care)", value: losText(ourLos) },
      { label: "Budget left", value: `$${Math.round(state.budget)}` },
    ],
    comparisons: [
      {
        label: "Adoption rate",
        you: `${Math.round(ourAdoption)}%`,
        real: `${Math.round(cal.global.adoption * 100)}%`,
      },
      {
        label: "Median stay (left in 7 days)",
        you: losText(ourLos),
        real: `${cal.los7Median} days`,
      },
      {
        label: "Euthanasia",
        you: pct(s.euthanized, s.intakes),
        real: `${Math.round(cal.global.euthanasia * 100)}%`,
      },
    ],
    caveat:
      `A week starts with an empty wing. Same-day means the middle animal left on intake day. The real median here is for animals that left within seven days; the full 2024 median is ${cal.dogLos} days.`,
    sources: [
      { label: "Source", value: "Austin Animal Center, via data.austintexas.gov" },
      { label: "Window", value: ctx.calibration.meta.window },
      { label: "Records", value: `${ctx.calibration.meta.intakeRows.toLocaleString()} intakes` },
      { label: "Matched", value: `${ctx.calibration.meta.matched.toLocaleString()} (${Math.round(ctx.calibration.meta.matchRate * 100)}%)` },
      { label: "Method", value: "Empirical survival model, not a forecast for any real shelter." },
    ],
    archiveStats: [
      { label: "Dog adoption", value: cal.dogAdoption },
      { label: "Cat adoption", value: cal.catAdoption },
      { label: "Median stay, dog", value: `${cal.dogLos} days` },
      { label: "Median stay, cat", value: `${cal.catLos} days` },
      { label: "Pit-type dogs", value: `${cal.pitAdoption} adopted · ${cal.pitLos} days` },
      { label: "Black cats", value: `${cal.blackCatAdoption} adopted` },
      { label: "Owner surrender", value: `${cal.surrenderAdoption} adopted` },
      { label: "Stray", value: `${cal.strayAdoption} adopted` },
      { label: "Neonatal", value: `${cal.neonatalTransfer} transferred` },
      { label: "Daily intake", value: `median ${cal.dailyMedian}, p90 ${cal.dailyP90}` },
    ],
    cta: state.scenario.cta,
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
    if (id === "floor") reason = base(0, 0) ?? (animal?.status !== "kennel" ? "Only for a kennelled animal" : undefined);
    if (id === "foster") {
      reason = base(1, 0);
      if (!reason && animal?.status === "medical") reason = "In the clinic";
      if (!reason && animal?.status === "foster") reason = "Already in foster";
      if (!reason && animal) {
        const free = state.fosters.find((f) => !f.animalId && fosterCompatible(f.kind, animal));
        if (!free) reason = "No compatible foster slot";
      }
    }
    if (id === "medical") {
      reason = base(1, 120);
      if (!reason && animal?.status === "foster") reason = "In a foster home";
      if (!reason && animal?.status === "medical") reason = "Already in the clinic";
    }
    if (id === "transfer") reason = base(1, 75);
    if (id === "bio") reason = base(1, 40);
    if (id === "euthanize") {
      reason = base(1, 0);
      if (!reason && animal && !isCrisis(animal)) reason = "Only for a medical or behavioural crisis";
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
