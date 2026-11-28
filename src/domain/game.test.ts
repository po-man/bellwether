import { describe, expect, it } from "vitest";
import calibrationJson from "../data/calibration.json";
import scenarioJson from "../data/scenario.json";
import type { CalibrationData, GameState, Scenario } from "./types";
import { createGame, matchPreview, reduce, type Context } from "./game";

const calibration = calibrationJson as unknown as CalibrationData;
const scenario = scenarioJson as unknown as Scenario;
const ctx: Context = { calibration };

const ACTIVE = new Set(["kennel", "floor", "foster", "medical", "overflow"]);

function active(state: GameState) {
  return state.animals.filter((a) => ACTIVE.has(a.status));
}

function bestPair(state: GameState) {
  let best: { adopterId: string; animalId: string; score: number } | null = null;
  for (const adopter of state.adopters) {
    for (const animal of active(state)) {
      const preview = matchPreview(state, adopter, animal);
      if (!preview) continue;
      if (!best || preview.score > best.score) {
        best = { adopterId: adopter.id, animalId: animal.id, score: preview.score };
      }
    }
  }
  return best;
}

function autoplay(seed: number, days = 7): GameState {
  let state = createGame(seed, scenario, calibration);
  for (let d = 1; d <= days; d += 1) {
    // Free placements first.
    for (const animal of active(state)) {
      if (animal.status === "kennel") {
        state = reduce(state, { type: "placeFloor", id: animal.id }, ctx);
      }
    }

    // Serve adopters greedily.
    for (let i = 0; i < 10; i += 1) {
      const pair = bestPair(state);
      if (!pair || pair.score < 0.2) break;
      state = reduce(
        state,
        { type: "serveAdopter", adopterId: pair.adopterId, animalId: pair.animalId },
        ctx
      );
    }

    // Spend actions: foster > clinic > transfer > bio.
    for (let i = 0; i < 3 && state.actionsLeft > 0; i += 1) {
      const animals = active(state);
      const fosterable = animals.find((a) => {
        if (a.status === "medical") return false;
        return state.fosters.some((f) => !f.animalId && (
          f.kind === "bottle"
            ? a.condition === "neonatal" || a.age === "baby"
            : f.kind === "dog"
              ? a.species === "dog"
              : a.species !== "dog" || a.age === "senior"
        ));
      });
      if (fosterable) {
        const slot = state.fosters.find((f) => !f.animalId && (
          f.kind === "bottle"
            ? fosterable.condition === "neonatal" || fosterable.age === "baby"
            : f.kind === "dog"
              ? fosterable.species === "dog"
              : fosterable.species !== "dog" || fosterable.age === "senior"
        ));
        if (slot) {
          state = reduce(state, { type: "foster", id: fosterable.id, slotId: slot.id }, ctx);
          continue;
        }
      }
      const sick = animals.find((a) => a.condition === "injured" || a.condition === "sick");
      if (sick && state.budget >= 120) {
        state = reduce(state, { type: "medical", id: sick.id }, ctx);
        continue;
      }
      const longStay = animals.find((a) => a.breed === "pit" && a.daysInShelter >= 4);
      if (longStay && state.budget >= 75) {
        state = reduce(state, { type: "transfer", id: longStay.id }, ctx);
        continue;
      }
      const floor = animals.find((a) => a.status === "floor" && a.bioDays === 0);
      if (floor && state.budget >= 40) {
        state = reduce(state, { type: "refreshBio", id: floor.id }, ctx);
        continue;
      }
      break;
    }

    state = reduce(state, { type: "endDay" }, ctx);
    if (d < days) state = reduce(state, { type: "nextDay" }, ctx);
  }
  return state;
}

describe("Bellwether domain", () => {
  it("creates a deterministic day one", () => {
    const a = createGame(42, scenario, calibration);
    const b = createGame(42, scenario, calibration);
    expect(a.animals.map((x) => x.name)).toEqual(b.animals.map((x) => x.name));
    expect(a.adopters.map((x) => x.name)).toEqual(b.adopters.map((x) => x.name));
    expect(a.animals.length).toBeGreaterThan(0);
    expect(a.kennels.length).toBe(24);
  });

  it("starts a fresh notebook with run-scoped log ids", () => {
    const a = createGame(777, scenario, calibration);
    const b = createGame(777, scenario, calibration);
    expect(a.log).toHaveLength(1);
    expect(b.log).toHaveLength(1);
    expect(a.runId).not.toBe(b.runId);
    expect(a.log[0].id).toBe(`${a.runId}-1-0`);
    expect(b.log[0].id).toBe(`${b.runId}-1-0`);
    expect(a.log[0].id).not.toBe(b.log[0].id);
  });

  it("plays seven days without breaking the budget or the loop", () => {
    const state = autoplay(777);
    expect(state.phase).toBe("report");
    expect(state.history).toHaveLength(7);
    expect(state.finalReport).not.toBeNull();
    expect(state.stats.intakes).toBeGreaterThan(20);
    expect(state.stats.intakes).toBeLessThan(90);
    expect(state.budget).toBeGreaterThanOrEqual(0);
    expect(state.stats.adopted + state.stats.transferred + state.stats.rto).toBeGreaterThan(0);
    for (const value of Object.values(state.stats)) {
      expect(Number.isFinite(value)).toBe(true);
    }
    expect(state.finalReport?.sources[0].value).toContain("Austin Animal Center");
  });

  it("is deterministic for the same seed", () => {
    const a = autoplay(1234);
    const b = autoplay(1234);
    expect(a.stats).toEqual(b.stats);
    expect(a.animals.map((x) => x.status)).toEqual(b.animals.map((x) => x.status));
  });

  it("refuses a match across species", () => {
    const state = createGame(9, scenario, calibration);
    const dog = state.animals.find((a) => a.species === "dog");
    const catAdopter = state.adopters.find((a) => a.species === "cat");
    if (dog && catAdopter) {
      expect(matchPreview(state, catAdopter, dog)).toBeNull();
    }
  });

  it("does not allow an action with no staff actions left", () => {
    let state = createGame(5, scenario, calibration);
    const ids = active(state).map((a) => a.id);
    state = { ...state, actionsLeft: 0 };
    const target = ids[0];
    const before = state.animals.find((a) => a.id === target)?.status;
    state = reduce(state, { type: "medical", id: target }, ctx);
    expect(state.animals.find((a) => a.id === target)?.status).toBe(before);
    expect(state.actionsLeft).toBe(0);
  });
});

describe("action effects", () => {
  it("keeps the new-bio lift temporary", () => {
    let state = createGame(31, scenario, calibration);
    const target = active(state).find((a) => a.status === "kennel");
    expect(target).toBeTruthy();
    const before = target!.adoptionBoost;
    state = reduce(state, { type: "refreshBio", id: target!.id }, ctx);
    const after = state.animals.find((a) => a.id === target!.id);
    expect(after?.bioDays).toBe(3);
    expect(after?.adoptionBoost).toBe(before);
  });
});
