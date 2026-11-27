import type {
  ActionId,
  ActionVM,
  AnimalVM,
  ArchiveVM,
  DayReportVM,
  FinalReportVM,
  GameViewModel,
  KennelVM,
  LogVM,
  ViewEvent,
} from "../contracts";
import type { Animal, CalibrationData, GameState } from "../domain/types";
import {
  actionAvailability,
  animalById,
  capacityOf,
  fosterOptions,
  densityOf,
  occupiedOf,
} from "../domain/game";

const ACTION_META: Record<
  ActionId,
  { label: string; cost: number; ap: number; hint: string }
> = {
  floor: {
    label: "Adoption floor",
    cost: 0,
    ap: 0,
    hint: "Visible to adopters. The kennel stays occupied.",
  },
  foster: {
    label: "Foster",
    cost: 0,
    ap: 1,
    hint: "Frees a kennel. Lowers stress. Uses a foster home.",
  },
  medical: {
    label: "Clinic",
    cost: 120,
    ap: 1,
    hint: "A check and a quiet run. Off the front room for two days.",
  },
  transfer: {
    label: "Partner transfer",
    cost: 75,
    ap: 1,
    hint: "Out today. Frees a kennel. The partner takes over.",
  },
  bio: {
    label: "New bio",
    cost: 40,
    ap: 1,
    hint: "Better photos and words. Raises interest for a few days.",
  },
  euthanize: {
    label: "Euthanise",
    cost: 0,
    ap: 1,
    hint: "Only when the medical or behavioural case is beyond us.",
  },
};

export function toAnimalVM(a: Animal): AnimalVM {
  return {
    id: a.id,
    name: a.name,
    species: a.species,
    age: a.age,
    breed: a.breed,
    color: a.color,
    condition: a.condition,
    intake: a.intake,
    ageLabel: a.ageLabel,
    breedLabel: a.breedLabel,
    colorLabel: a.colorLabel,
    foundAt: a.foundAt,
    caseNo: a.caseNo,
    similar: a.similar,
    daysInShelter: a.daysInShelter,
    stress: Math.round(a.stress),
    status: a.status,
    slotId: a.slotId,
    bioDays: a.bioDays,
    story: a.story,
    isNew: a.isNew,
  };
}

function actionsFor(state: GameState, animal: Animal | undefined): ActionVM[] {
  if (!animal) return [];
  const availability = actionAvailability(state, animal);
  return availability.map((entry) => {
    const meta = ACTION_META[entry.id];
    return {
      id: entry.id,
      label: meta.label,
      cost: meta.cost,
      ap: meta.ap,
      disabled: entry.disabled,
      reason: entry.reason,
      hint: meta.hint,
    };
  });
}

function archiveOf(cal: CalibrationData): ArchiveVM {
  return {
    meta: {
      source: cal.meta.source,
      window: cal.meta.window,
      intakeRows: cal.meta.intakeRows,
      uniqueAnimals: cal.meta.uniqueAnimals,
      matched: cal.meta.matched,
      matchRate: cal.meta.matchRate,
      note: cal.meta.note,
      sourceUrl: cal.meta.intakesPage,
    },
    stats: {
      dogAdoption: cal.stats.dogAdoption,
      catAdoption: cal.stats.catAdoption,
      dogLos: cal.stats.dogLos,
      catLos: cal.stats.catLos,
      pitAdoption: cal.stats.pitAdoption,
      pitLos: cal.stats.pitLos,
      blackCatAdoption: cal.stats.blackCatAdoption,
      otherCatAdoption: cal.stats.otherCatAdoption,
      surrenderAdoption: cal.stats.surrenderAdoption,
      strayAdoption: cal.stats.strayAdoption,
      neonatalTransfer: cal.stats.neonatalTransfer,
      dailyMedian: cal.stats.dailyMedian,
      dailyP90: cal.stats.dailyP90,
    },
  };
}

function dayReportOf(state: GameState): DayReportVM | null {
  if (!state.report) return null;
  return { ...state.report };
}

function finalReportOf(state: GameState): FinalReportVM | null {
  if (!state.finalReport) return null;
  return { ...state.finalReport };
}

export function toViewModel(state: GameState, cal: CalibrationData): GameViewModel {
  const selectedAnimal = animalById(state, state.selectedId);
  const selected = selectedAnimal && selectedAnimal.status !== "adopted" && selectedAnimal.status !== "transferred" && selectedAnimal.status !== "rto" && selectedAnimal.status !== "euthanized" && selectedAnimal.status !== "died"
    ? toAnimalVM(selectedAnimal)
    : null;

  const kennels: KennelVM[] = state.kennels.map((k) => {
    const animal = k.animalId ? animalById(state, k.animalId) : undefined;
    return {
      id: k.id,
      kind: k.kind,
      label: k.label,
      animal: animal && animal.status !== "adopted" && animal.status !== "transferred" && animal.status !== "rto" && animal.status !== "euthanized" && animal.status !== "died" ? toAnimalVM(animal) : null,
    };
  });

  const fosterChoices = selectedAnimal && selectedAnimal.status !== "medical" ? fosterOptions(state, selectedAnimal) : [];
  const fosters = state.fosters.map((f) => {
    const animal = f.animalId ? animalById(state, f.animalId) : undefined;
    return {
      id: f.id,
      kind: f.kind,
      label: f.label,
      animal: animal ? toAnimalVM(animal) : null,
      compatible: fosterChoices.find((c) => c.id === f.id)?.compatible,
    };
  });

  const active = state.animals.filter((a) =>
    ["kennel", "floor", "foster", "medical", "overflow"].includes(a.status)
  );

  const events: ViewEvent[] = state.events.map((e, i) => ({
    id: `${state.revision}-${i}-${e.type}`,
    kind: e.type,
    animalId: "animalId" in e ? e.animalId : undefined,
  }));

  const log: LogVM[] = state.log.slice(-10).map((l) => ({
    id: l.id,
    day: l.day,
    text: l.text,
    tone: l.tone,
  }));

  return {
    revision: state.revision,
    seed: state.seed,
    day: state.day,
    maxDays: state.maxDays,
    phase: state.phase,
    budget: Math.round(state.budget),
    morale: Math.round(state.morale),
    actionsLeft: state.actionsLeft,
    actionsMax: state.actionsMax,
    totals: {
      intakes: state.stats.intakes,
      adopted: state.stats.adopted,
      transferred: state.stats.transferred,
      rto: state.stats.rto,
      euthanized: state.stats.euthanized,
      died: state.stats.died,
      welfare: state.stats.welfareIncidents,
      movedOut: state.stats.adopted + state.stats.transferred + state.stats.rto,
    },
    kennels,
    fosters,
    overflow: active.filter((a) => a.status === "overflow").map(toAnimalVM),
    newcomers: active.filter((a) => a.isNew).map(toAnimalVM),
    adopters: state.adopters.map((a) => ({ ...a })),
    history: (state.history ?? []).map((h) => ({ ...h })),
    selected,
    actions: actionsFor(state, selectedAnimal),
    log,
    report: dayReportOf(state),
    finalReport: finalReportOf(state),
    archive: archiveOf(cal),
    events,
    scenario: {
      city: state.scenario.city,
      shelter: state.scenario.shelter,
      tagline: state.scenario.tagline,
      intro: state.scenario.intro,
      howTo: state.scenario.howTo,
      contentWarning: state.scenario.contentWarning,
      days: state.scenario.days,
      dayNames: state.scenario.dayNames,
      corridorCapacity: state.scenario.corridorCapacity,
      cta: state.scenario.cta,
    },
  };
}

export function summaryLine(state: GameState): string {
  return `${occupiedOf(state)}/${capacityOf(state)} kennels · ${Math.round(densityOf(state) * 100)}% full`;
}
