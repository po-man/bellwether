/**
 * Shared contracts between the domain, application and view layers.
 * Types only. No logic, no imports.
 */

export type Species = "dog" | "cat" | "bird";
export type AgeGroup = "baby" | "young" | "adult" | "senior";
export type BreedGroup = "pit" | "small" | "shepherd" | "hound" | "domestic" | "fancy" | "other";
export type ColorGroup = "black" | "white" | "brown" | "grey" | "ginger" | "multi" | "other";
export type Condition = "normal" | "injured" | "sick" | "neonatal" | "aged" | "behavior" | "other";
export type IntakeType = "stray" | "surrender" | "assist" | "abandoned" | "wildlife" | "other";
export type Outcome = "adoption" | "transfer" | "rto" | "euthanasia" | "died" | "other";
export type AnimalStatus =
  | "kennel"
  | "floor"
  | "foster"
  | "medical"
  | "overflow"
  | "adopted"
  | "transferred"
  | "rto"
  | "euthanized"
  | "died";
export type FosterKind = "bottle" | "dog" | "quiet";
export type Phase = "day" | "night" | "report";
export type ActionId = "floor" | "foster" | "medical" | "transfer" | "bio" | "euthanize";

export interface MessageRef {
  key: string;
  params?: Record<string, string | number>;
}

export type LocalizedValue = string | MessageRef;

/** Player intents are the only way the view can change the model. */
export type PlayerIntent =
  | { type: "select"; id: string | null }
  | { type: "placeFloor"; id: string }
  | { type: "foster"; id: string; slotId: string }
  | { type: "medical"; id: string }
  | { type: "transfer"; id: string }
  | { type: "refreshBio"; id: string }
  | { type: "euthanize"; id: string }
  | { type: "serveAdopter"; adopterId: string; animalId: string }
  | { type: "endDay" }
  | { type: "nextDay" }
  | { type: "newGame"; seed?: number };

export interface MatchPreview {
  score: number;
  label: "strong" | "possible" | "long";
  reasons: string[];
}

export interface AnimalVM {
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
  daysInShelter: number;
  stress: number;
  status: AnimalStatus;
  slotId: string | null;
  bioDays: number;
  story: string;
  isNew: boolean;
}

export interface KennelVM {
  id: string;
  kind: "dog" | "cat" | "small";
  label: string;
  animal: AnimalVM | null;
}

export interface FosterVM {
  id: string;
  kind: FosterKind;
  label: string;
  animal: AnimalVM | null;
  compatible?: boolean;
}

export interface AdopterVM {
  id: string;
  name: string;
  quote: string;
  species: Species;
  age: AgeGroup | "any";
  breed: BreedGroup | "any";
  color: ColorGroup | "any";
}

export interface ActionVM {
  id: ActionId;
  label: string;
  cost: number;
  ap: number;
  disabled: boolean;
  reason?: string;
  hint: string;
}

export interface LogVM {
  id: string;
  day: number;
  text: string;
  tone: "good" | "bad" | "neutral" | "info";
}

export interface DaySummaryVM {
  day: number;
  intakes: number;
  adopted: number;
  transferred: number;
  rto: number;
  euthanized: number;
  died: number;
  welfare: number;
}

export interface DayReportVM {
  day: number;
  headline: string;
  lines: Array<{ label: string; value: string; tone?: "good" | "bad" | "neutral" }>;
  notes: string[];
  realNote?: string;
  nextLabel: string;
}

export interface FinalReportVM {
  headline: string;
  deck: string;
  lines: Array<{ label: string; value: string }>;
  comparisons: Array<{ label: string; you: string; real: string }>;
  caveat: string;
  sources: Array<{ label: string; value: string }>;
  archiveStats: Array<{ label: string; value: string }>;
  cta: { label: string; url: string };
}

export interface ViewEvent {
  id: string;
  kind:
    | "intake"
    | "adopted"
    | "transferred"
    | "rto"
    | "euthanized"
    | "died"
    | "outbreak"
    | "action"
    | "matchFailed"
    | "dayEnded";
  animalId?: string;
  text?: string;
}

export interface ScenarioVM {
  city: string;
  shelter: string;
  tagline: string;
  intro: string;
  howTo: string[];
  contentWarning: string;
  days: number;
  dayNames: string[];
  dayNamesShort: string[];
  corridorCapacity: number;
  cta: { label: string; url: string };
}

export interface ArchiveVM {
  meta: {
    source: string;
    window: string;
    intakeRows: number;
    uniqueAnimals: number;
    matched: number;
    matchRate: number;
    note: string;
    sourceUrl: string;
  };
  stats: {
    dogAdoption: string;
    catAdoption: string;
    dogLos: number;
    catLos: number;
    pitAdoption: string;
    pitLos: number;
    blackCatAdoption: string;
    otherCatAdoption: string;
    surrenderAdoption: string;
    strayAdoption: string;
    neonatalTransfer: string;
    dailyMedian: number;
    dailyP90: number;
  };
}

export interface GameViewModel {
  locale: "en" | "zh-HK";
  runId: string;
  revision: number;
  seed: number;
  day: number;
  maxDays: number;
  phase: Phase;
  budget: number;
  morale: number;
  actionsLeft: number;
  actionsMax: number;
  totals: { intakes: number; adopted: number; transferred: number; rto: number; euthanized: number; died: number; welfare: number; movedOut: number };
  kennels: KennelVM[];
  fosters: FosterVM[];
  overflow: AnimalVM[];
  newcomers: AnimalVM[];
  adopters: AdopterVM[];
  selected: AnimalVM | null;
  actions: ActionVM[];
  log: LogVM[];
  history: DaySummaryVM[];
  report: DayReportVM | null;
  finalReport: FinalReportVM | null;
  archive: ArchiveVM;
  events: ViewEvent[];
  scenario: ScenarioVM;
}
