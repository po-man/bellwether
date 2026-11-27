import { createRoot } from "react-dom/client";
import calibration from "./data/calibration.json";
import scenario from "./data/scenario.json";
import { GameController, seedFromUrl } from "./application/controller";
import type { CalibrationData, Scenario } from "./domain/types";
import { App } from "./view/dom/App";
import "./styles.css";

const controller = new GameController({
  calibration: calibration as unknown as CalibrationData,
  scenario: scenario as unknown as Scenario,
  seed: seedFromUrl(),
});

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");

createRoot(root).render(<App store={controller.store} api={controller} />);
