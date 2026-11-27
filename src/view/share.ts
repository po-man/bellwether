import type { GameViewModel } from "../contracts";
import { drawReportPoster, POSTER_HEIGHT, POSTER_WIDTH } from "./report-poster";

/**
 * "Save the front page" is the same 9:16 poster shown in the mobile report,
 * so the share image is what the player actually saw.
 */
export function downloadFrontPage(vm: GameViewModel): void {
  if (!vm.finalReport) return;

  const canvas = document.createElement("canvas");
  canvas.width = POSTER_WIDTH;
  canvas.height = POSTER_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  drawReportPoster(ctx, vm);

  const link = document.createElement("a");
  link.download = `bellwether-week-${vm.seed}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
