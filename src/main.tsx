import { createRoot } from "react-dom/client";
import calibration from "./data/calibration.json";
import scenario from "./data/scenario.json";
import { GameController, seedFromUrl } from "./application/controller";
import type { CalibrationData, Scenario } from "./domain/types";
import { App } from "./view/dom/App";
import { LocaleProvider } from "./i18n/LocaleProvider";
import { detectLocale } from "./i18n";
import "./styles.css";

const controller = new GameController({
  calibration: calibration as unknown as CalibrationData,
  scenario: scenario as unknown as Scenario,
  seed: seedFromUrl(),
});

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");

const initialLocale = detectLocale();

createRoot(root).render(
  <LocaleProvider initialLocale={initialLocale} onChange={controller.setLocale}>
    <App store={controller.store} api={controller} />
  </LocaleProvider>
);
