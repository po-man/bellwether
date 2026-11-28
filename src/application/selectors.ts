import type {
  ActionId,
  ActionVM,
  AnimalVM,
  ArchiveVM,
  DayReportVM,
  FinalReportVM,
  GameViewModel,
  KennelVM,
  LocalizedValue,
  LogVM,
  MessageRef,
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
import {
  dayName,
  dayNameShort,
  localizeAgeLabel,
  localizeBreedLabel,
  localizeColorLabel,
  localizeLocation,
  localizeLogMessage,
  localizeValue,
  localizeWindow,
  translate,
  type Locale,
  type MessageKey,
} from "../i18n";

const ACTION_META: Record<
  ActionId,
  { label: string; cost: number; ap: number; hint: string }
> = {
  floor: {
    label: "action.floor.label",
    cost: 0,
    ap: 0,
    hint: "action.floor.hint",
  },
  foster: {
    label: "action.foster.label",
    cost: 0,
    ap: 1,
    hint: "action.foster.hint",
  },
  medical: {
    label: "action.medical.label",
    cost: 120,
    ap: 1,
    hint: "action.medical.hint",
  },
  transfer: {
    label: "action.transfer.label",
    cost: 75,
    ap: 1,
    hint: "action.transfer.hint",
  },
  bio: {
    label: "action.bio.label",
    cost: 40,
    ap: 1,
    hint: "action.bio.hint",
  },
  euthanize: {
    label: "action.euthanize.label",
    cost: 0,
    ap: 1,
    hint: "action.euthanize.hint",
  },
};

const STORY_CONDITIONS = new Set(["injured", "sick", "neonatal", "aged", "behavior"]);

function storyFor(animal: Animal, locale: Locale): string {
  const found = localizeLocation(animal.foundAt, locale);
  const base = translate(locale, `story.${animal.intake}` as MessageKey, { found });
  if (!STORY_CONDITIONS.has(animal.condition)) return base;
  return `${base} ${translate(locale, `story.${animal.condition}` as MessageKey)}`;
}

export function toAnimalVM(a: Animal, locale: Locale): AnimalVM {
  return {
    id: a.id,
    name: a.name,
    species: a.species,
    age: a.age,
    breed: a.breed,
    color: a.color,
    condition: a.condition,
    intake: a.intake,
    ageLabel: localizeAgeLabel(a.ageLabel, locale),
    breedLabel: localizeBreedLabel(a.breedLabel, locale),
    colorLabel: localizeColorLabel(a.colorLabel, locale),
    foundAt: localizeLocation(a.foundAt, locale),
    caseNo: a.caseNo,
    similar: a.similar,
    daysInShelter: a.daysInShelter,
    stress: Math.round(a.stress),
    status: a.status,
    slotId: a.slotId,
    bioDays: a.bioDays,
    story: storyFor(a, locale),
    isNew: a.isNew,
  };
}

function actionsFor(state: GameState, animal: Animal | undefined, locale: Locale): ActionVM[] {
  if (!animal) return [];
  const availability = actionAvailability(state, animal);
  return availability.map((entry) => {
    const meta = ACTION_META[entry.id];
    return {
      id: entry.id,
      label: translate(locale, meta.label as MessageKey),
      cost: meta.cost,
      ap: meta.ap,
      disabled: entry.disabled,
      reason: entry.reason
        ? translate(locale, entry.reason as MessageKey)
        : undefined,
      hint: translate(locale, meta.hint as MessageKey),
    };
  });
}

function archiveOf(cal: CalibrationData, locale: Locale): ArchiveVM {
  return {
    meta: {
      source: cal.meta.source,
      window: localizeWindow(cal.meta.window, locale),
      intakeRows: cal.meta.intakeRows,
      uniqueAnimals: cal.meta.uniqueAnimals,
      matched: cal.meta.matched,
      matchRate: cal.meta.matchRate,
      note: translate(locale, "archive.note"),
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

function localizeLines(
  lines: Array<{ label: string; value: LocalizedValue; tone?: "good" | "bad" | "neutral" }>,
  locale: Locale
) {
  return lines.map((line) => ({
    label: translate(locale, line.label as MessageKey),
    value: localizeValue(line.value, locale),
    tone: line.tone,
  }));
}

function dayReportOf(state: GameState, locale: Locale): DayReportVM | null {
  const report = state.report;
  if (!report) return null;
  return {
    day: report.day,
    headline: localizeValue(report.headline, locale),
    lines: localizeLines(report.lines, locale),
    notes: report.notes.map((note: MessageRef) => localizeLogMessage(note, locale)),
    realNote: report.realNote ? localizeValue(report.realNote, locale) : undefined,
    nextLabel: translate(locale, report.nextLabel as MessageKey),
  };
}

function finalReportOf(state: GameState, locale: Locale): FinalReportVM | null {
  const report = state.finalReport;
  if (!report) return null;
  return {
    headline: localizeValue(report.headline, locale),
    deck: localizeValue(report.deck, locale),
    lines: localizeLines(report.lines, locale),
    comparisons: report.comparisons.map((comparison) => ({
      label: translate(locale, comparison.label as MessageKey),
      you: localizeValue(comparison.you, locale),
      real: localizeValue(comparison.real, locale),
    })),
    caveat: localizeValue(report.caveat, locale),
    sources: report.sources.map((source) => ({
      label: translate(locale, source.label as MessageKey),
      value:
        source.label === "report.source.window"
          ? localizeWindow(localizeValue(source.value, locale), locale)
          : localizeValue(source.value, locale),
    })),
    archiveStats: report.archiveStats.map((stat) => ({
      label: translate(locale, stat.label as MessageKey),
      value: localizeValue(stat.value, locale),
    })),
    cta: {
      label: translate(locale, report.cta.label as MessageKey),
      url: report.cta.url,
    },
  };
}

export function toViewModel(
  state: GameState,
  cal: CalibrationData,
  locale: Locale
): GameViewModel {
  const selectedAnimal = animalById(state, state.selectedId);
  const selected = selectedAnimal && selectedAnimal.status !== "adopted" && selectedAnimal.status !== "transferred" && selectedAnimal.status !== "rto" && selectedAnimal.status !== "euthanized" && selectedAnimal.status !== "died"
    ? toAnimalVM(selectedAnimal, locale)
    : null;

  const kennels: KennelVM[] = state.kennels.map((k) => {
    const animal = k.animalId ? animalById(state, k.animalId) : undefined;
    return {
      id: k.id,
      kind: k.kind,
      label: k.label,
      animal: animal && animal.status !== "adopted" && animal.status !== "transferred" && animal.status !== "rto" && animal.status !== "euthanized" && animal.status !== "died" ? toAnimalVM(animal, locale) : null,
    };
  });

  const fosterChoices = selectedAnimal && selectedAnimal.status !== "medical" ? fosterOptions(state, selectedAnimal) : [];
  const fosters = state.fosters.map((f) => {
    const animal = f.animalId ? animalById(state, f.animalId) : undefined;
    return {
      id: f.id,
      kind: f.kind,
      label: translate(locale, `foster.${f.kind}` as MessageKey),
      animal: animal ? toAnimalVM(animal, locale) : null,
      compatible: fosterChoices.find((c) => c.id === f.id)?.compatible,
    };
  });

  const active = state.animals.filter((a) =>
    ["kennel", "floor", "foster", "medical", "overflow"].includes(a.status)
  );

  const events: ViewEvent[] = state.events.map((e, i) => ({
    id: `${state.runId}-${state.revision}-${i}-${e.type}`,
    kind: e.type,
    animalId: "animalId" in e ? e.animalId : undefined,
  }));

  const log: LogVM[] = state.log.slice(-10).map((l) => ({
    id: l.id,
    day: l.day,
    text: localizeLogMessage(l.message, locale),
    tone: l.tone,
  }));

  return {
    locale,
    runId: state.runId,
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
    overflow: active.filter((a) => a.status === "overflow").map((a) => toAnimalVM(a, locale)),
    newcomers: active.filter((a) => a.isNew).map((a) => toAnimalVM(a, locale)),
    adopters: state.adopters.map((a) => ({
      ...a,
      quote: translate(locale, a.quote as MessageKey),
    })),
    history: (state.history ?? []).map((h) => ({ ...h })),
    selected,
    actions: actionsFor(state, selectedAnimal, locale),
    log,
    report: dayReportOf(state, locale),
    finalReport: finalReportOf(state, locale),
    archive: archiveOf(cal, locale),
    events,
    scenario: {
      city: translate(locale, "scenario.city"),
      shelter: translate(locale, "scenario.shelter"),
      tagline: translate(locale, "scenario.tagline"),
      intro: translate(locale, "scenario.intro"),
      howTo: [1, 2, 3, 4].map((n) => translate(locale, `scenario.howTo.${n}` as MessageKey)),
      contentWarning: translate(locale, "scenario.warning"),
      days: state.scenario.days,
      dayNames: [0, 1, 2, 3, 4, 5, 6].map((i) => dayName(locale, i)),
      dayNamesShort: [0, 1, 2, 3, 4, 5, 6].map((i) => dayNameShort(locale, i)),
      corridorCapacity: state.scenario.corridorCapacity,
      cta: {
        label: translate(locale, "scenario.cta"),
        url: state.scenario.cta.url,
      },
    },
  };
}

export function summaryLine(state: GameState): string {
  return `${occupiedOf(state)}/${capacityOf(state)} kennels · ${Math.round(densityOf(state) * 100)}% full`;
}
