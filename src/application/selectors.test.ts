import { describe, expect, it } from "vitest";
import calibrationJson from "../data/calibration.json";
import scenarioJson from "../data/scenario.json";
import type { CalibrationData, Scenario } from "../domain/types";
import { createGame } from "../domain/game";
import { toViewModel } from "./selectors";

const calibration = calibrationJson as unknown as CalibrationData;
const scenario = scenarioJson as unknown as Scenario;

describe("view model", () => {
  it("keeps the full notebook history", () => {
    const state = createGame(42, scenario, calibration);
    state.log = Array.from({ length: 14 }, (_, index) => ({
      id: `${state.runId}-1-${index}`,
      day: 1,
      message: { key: "log.doorsOpen", params: { dayIndex: 0 } },
      tone: "info" as const,
    }));

    const vm = toViewModel(state, calibration, "en");
    expect(vm.log).toHaveLength(14);
  });
});
