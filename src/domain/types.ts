import type {
  AgeGroup,
  LocalizedValue,
  MessageRef,
  AnimalStatus,
  BreedGroup,
  ColorGroup,
  Condition,
  FosterKind,
  IntakeType,
  Outcome,
  Phase,
  Species,
} from "../contracts";

export interface HazardProfile {
  n: number;
  outcomes: Record<Outcome, number>;
  counts?: Record<Outcome, number>;
  los: { p10: number; p25: number; p50: number; p75: number; p90: number };
  hazards: Record<Outcome, number[]>;
}

export interface IntakeSample {
  species: Species;
  age: AgeGroup;
  breed: BreedGroup;
  color: ColorGroup;
  condition: Condition;
  intake: IntakeType;
  ageLabel: string;
  breedLabel: string;
  colorLabel: string;
  foundAt: string;
  similar: number;
}

export interface CalibrationData {
  meta: {
    source: string;
    intakesUrl: string;
    intakesPage: string;
    outcomesUrl: string;
    window: string;
    springWindow: string;
    generatedAt: string;
    intakeRows: number;
    uniqueAnimals: number;
    matched: number;
    matchRate: number;
    note: string;
  };
  stats: {
    intakes: number;
    uniqueAnimals: number;
    matched: number;
    matchRate: number;
    dogs: number;
    cats: number;
    dogAdoption: string;
    catAdoption: string;
    dogEuth: string;
    catEuth: string;
    dogLos: number;
    catLos: number;
    pitN: number;
    pitAdoption: string;
    pitLos: number;
    otherDogN: number;
    otherDogAdoption: string;
    otherDogLos: number;
    blackCatN: number;
    blackCatAdoption: string;
    blackCatLos: number;
    otherCatN: number;
    otherCatAdoption: string;
    otherCatLos: number;
    blackDogN: number;
    blackDogAdoption: string;
    otherDogColorN: number;
    otherDogColorAdoption: string;
    surrenderN: number;
    surrenderAdoption: string;
    strayN: number;
    strayAdoption: string;
    neonatalN: number;
    neonatalTransfer: string;
    dailyMedian: number;
    dailyP90: number;
    dailyMax: number;
    los7Median: number;
    los7N: number;
    monthCounts: Record<string, number>;
    global: Record<Outcome, number>;
  };
  profiles: {
    full: Record<string, HazardProfile>;
    mid: Record<string, HazardProfile>;
    age: Record<string, HazardProfile>;
    species: Record<string, HazardProfile>;
    global: HazardProfile;
  };
  intakeSamples: IntakeSample[];
}

export interface Scenario {
  id: string;
  city: string;
  shelter: string;
  tagline: string;
  intro: string;
  howTo: string[];
  contentWarning: string;
  days: number;
  dayNames: string[];
  dogKennels: number;
  catKennels: number;
  smallKennels: number;
  corridorCapacity: number;
  fosterSlots: Array<{ id: string; kind: FosterKind; label: string }>;
  startBudget: number;
  dailyBurn: number;
  actionsPerDay: number;
  startMorale: number;
  intake: [number, number];
  adopters: [number, number];
  season: string;
  cta: { label: string; url: string };
}

export interface Animal {
  id: string;
  name: string;
  species: Species;
  age: AgeGroup;
  breed: BreedGroup;
  color: ColorGroup;
  condition: Condition;
  intake: IntakeType;
  ageLabel: string;
  breedLabel: string;
  colorLabel: string;
  foundAt: string;
  caseNo: string;
  similar: number;
  sex: string;
  dayIn: number;
  daysInShelter: number;
  stress: number;
  status: AnimalStatus;
  slotId: string | null;
  bioDays: number;
  medicalDays: number;
  adoptionBoost: number;
  isNew: boolean;
  outcomeDay?: number;
}

export interface Kennel {
  id: string;
  kind: "dog" | "cat" | "small";
  label: string;
  animalId: string | null;
}

export interface FosterSlot {
  id: string;
  kind: FosterKind;
  label: string;
  animalId: string | null;
}

export interface Adopter {
  id: string;
  name: string;
  /** Message key for the localised quote, e.g. quote.dog.any.1. */
  quote: string;
  species: Species;
  age: AgeGroup | "any";
  breed: BreedGroup | "any";
  color: ColorGroup | "any";
}

export interface LogEntry {
  id: string;
  day: number;
  message: MessageRef;
  tone: "good" | "bad" | "neutral" | "info";
}

export interface Stats {
  intakes: number;
  adopted: number;
  transferred: number;
  rto: number;
  euthanized: number;
  died: number;
  welfareIncidents: number;
  spend: number;
}

export interface DaySummary {
  day: number;
  intakes: number;
  adopted: number;
  transferred: number;
  rto: number;
  euthanized: number;
  died: number;
  welfare: number;
  spend: number;
}

export interface DayReport {
  day: number;
  headline: MessageRef;
  lines: Array<{ label: string; value: LocalizedValue; tone?: "good" | "bad" | "neutral" }>;
  notes: MessageRef[];
  realNote?: MessageRef;
  nextLabel: string;
}

export interface FinalReport {
  headline: MessageRef;
  deck: MessageRef;
  lines: Array<{ label: string; value: LocalizedValue }>;
  comparisons: Array<{ label: string; you: LocalizedValue; real: LocalizedValue }>;
  caveat: MessageRef;
  sources: Array<{ label: string; value: LocalizedValue }>;
  archiveStats: Array<{ label: string; value: LocalizedValue }>;
  cta: { label: string; url: string };
}

export type DomainEvent =
  | { type: "intake"; animalId: string }
  | { type: "adopted"; animalId: string }
  | { type: "transferred"; animalId: string }
  | { type: "rto"; animalId: string }
  | { type: "euthanized"; animalId: string }
  | { type: "died"; animalId: string }
  | { type: "outbreak" }
  | { type: "action"; animalId: string }
  | { type: "matchFailed"; animalId: string }
  | { type: "dayEnded"; day: number };

export interface GameState {
  runId: string;
  seed: number;
  rngCounter: number;
  revision: number;
  day: number;
  maxDays: number;
  phase: Phase;
  budget: number;
  morale: number;
  actionsLeft: number;
  actionsMax: number;
  animals: Animal[];
  kennels: Kennel[];
  fosters: FosterSlot[];
  adopters: Adopter[];
  selectedId: string | null;
  log: LogEntry[];
  stats: Stats;
  today: Stats;
  history: DaySummary[];
  report: DayReport | null;
  finalReport: FinalReport | null;
  densityStreak: number;
  events: DomainEvent[];
  scenario: Scenario;
}
