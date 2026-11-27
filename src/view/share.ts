import type { GameViewModel } from "../contracts";
import { GAME_URL } from "./config";
import type { MessageKey } from "../i18n";
import { drawReportPoster, POSTER_HEIGHT, POSTER_WIDTH } from "./report-poster";

const FILE_NAME = "bellwether-week.png";

type ShareOutcome = "shared" | "downloaded" | "cancelled";

function renderPoster(
  vm: GameViewModel,
  t: (key: MessageKey, params?: Record<string, string | number>) => string
): HTMLCanvasElement | null {
  if (!vm.finalReport) return null;

  const canvas = document.createElement("canvas");
  canvas.width = POSTER_WIDTH;
  canvas.height = POSTER_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  drawReportPoster(ctx, vm, t);
  return canvas;
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

function downloadBlob(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.download = FILE_NAME;
  link.href = url;
  link.click();
  // Safari needs the URL to survive the click tick.
  window.setTimeout(() => URL.revokeObjectURL(url), 2_000);
}

/**
 * The report image is the same 9:16 poster shown in the mobile report. When the
 * browser can share files we open the native sheet; otherwise we download the
 * PNG. A user-cancelled share stays cancelled instead of silently downloading.
 */
export async function shareFrontPage(
  vm: GameViewModel,
  t: (key: MessageKey, params?: Record<string, string | number>) => string
): Promise<ShareOutcome> {
  const canvas = renderPoster(vm, t);
  if (!canvas) return "cancelled";

  const blob = await canvasToBlob(canvas);
  if (!blob) return "cancelled";

  const nav = navigator as Navigator & {
    canShare?: (data?: ShareData) => boolean;
  };

  if (nav.share && nav.canShare) {
    const file = new File([blob], FILE_NAME, { type: "image/png" });
    if (nav.canShare({ files: [file] })) {
      try {
        await nav.share({
          files: [file],
          title: t("share.title"),
          text: t("share.text", { url: GAME_URL }),
        });
        return "shared";
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return "cancelled";
        }
        // Any other failure falls back to the download path below.
      }
    }
  }

  downloadBlob(blob);
  return "downloaded";
}
