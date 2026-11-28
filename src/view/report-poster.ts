import type { GameViewModel } from "../contracts";
import qrcode from "qrcode-generator";
import { GAME_URL } from "./config";
import type { MessageKey } from "../i18n";

export const POSTER_WIDTH = 1080;
export const POSTER_HEIGHT = 1440;

const PAPER = "#f3ebdd";
const PAPER_2 = "#e9deca";
const PAPER_3 = "#dccdb2";
const INK = "#211d19";
const INK_SOFT = "#4a4239";
const RUST = "#c4552d";
const SAGE = "#7c8b6f";
const BLUE = "#5f7f8f";
const GREY = "#8c8a82";
const LINE = "rgba(33, 29, 25, 0.22)";
const SERIF = "Iowan Old Style, Palatino, Georgia, \"Noto Serif TC\", \"Songti TC\", \"PingFang HK\", serif";
const SANS = "'Avenir Next', 'Segoe UI', \"PingFang HK\", \"Noto Sans TC\", sans-serif";

const MOSAIC = [
  { key: "adopted", label: "poster.legend.adopted", color: RUST },
  { key: "transferred", label: "poster.legend.transferred", color: SAGE },
  { key: "rto", label: "poster.legend.toOwner", color: BLUE },
  { key: "euthanized", label: "poster.legend.euthanised", color: INK },
  { key: "died", label: "poster.legend.died", color: GREY },
  { key: "still", label: "poster.legend.still", color: PAPER_3 },
] as const;

function wrap(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(/\s+/);
  let line = "";
  const flush = () => {
    if (!line) return;
    ctx.fillText(line, x, y);
    y += lineHeight;
    line = "";
  };

  for (const word of words) {
    if (!word) continue;
    // A URL or case id can be wider than the column. Break it by character
    // rather than letting it run out of the poster.
    if (ctx.measureText(word).width > maxWidth) {
      flush();
      let chunk = "";
      for (const char of word) {
        const test = chunk + char;
        if (chunk && ctx.measureText(test).width > maxWidth) {
          ctx.fillText(chunk, x, y);
          y += lineHeight;
          chunk = char;
        } else {
          chunk = test;
        }
      }
      line = chunk;
      continue;
    }

    const test = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(test).width > maxWidth) {
      flush();
      line = word;
    } else {
      line = test;
    }
  }

  if (line) {
    ctx.fillText(line, x, y);
    y += lineHeight;
  }
  return y;
}

/**
 * The headline is the one line the poster must not wrap. Shrink it until it
 * fits rather than letting a long week title become two ragged lines.
 */
function fitHeadline(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  start = 78,
  min = 52
): number {
  let size = start;
  while (size > min) {
    ctx.font = `700 ${size}px ${SERIF}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 1;
  }
  return size;
}

function rule(ctx: CanvasRenderingContext2D, y: number, double = false) {
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(64, y);
  ctx.lineTo(POSTER_WIDTH - 64, y);
  if (double) {
    ctx.moveTo(64, y + 5);
    ctx.lineTo(POSTER_WIDTH - 64, y + 5);
  }
  ctx.stroke();
}

function paw(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  scale = 1
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y + 3 * scale, 4.5 * scale, 3.5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - 5 * scale, y - 2 * scale, 2.2 * scale, 0, Math.PI * 2);
  ctx.arc(x, y - 4 * scale, 2.2 * scale, 0, Math.PI * 2);
  ctx.arc(x + 5 * scale, y - 2 * scale, 2.2 * scale, 0, Math.PI * 2);
  ctx.fill();
}

function drawCrest(ctx: CanvasRenderingContext2D, label: string) {
  ctx.fillStyle = PAPER_2;
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(64, 40, 120, 100, 7);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = PAPER_3;
  ctx.strokeStyle = INK_SOFT;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(72, 86);
  ctx.lineTo(124, 58);
  ctx.lineTo(176, 86);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = PAPER;
  ctx.beginPath();
  ctx.rect(80, 86, 88, 32);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = RUST;
  ctx.beginPath();
  ctx.rect(142, 96, 14, 22);
  ctx.fill();

  ctx.fillStyle = BLUE;
  ctx.beginPath();
  ctx.rect(92, 94, 16, 13);
  ctx.fill();
  ctx.strokeStyle = PAPER;
  ctx.stroke();

  // Keep the label below the house body, not on top of it.
  ctx.fillStyle = INK_SOFT;
  ctx.font = `700 8px ${SANS}`;
  ctx.textAlign = "center";
  ctx.fillText(label, 124, 132);
  ctx.textAlign = "left";
}

function drawMosaic(
  ctx: CanvasRenderingContext2D,
  vm: GameViewModel,
  top: number,
  t: (key: MessageKey, params?: Record<string, string | number>) => string
): { bottom: number; width: number; x: number } {
  const intakes = Math.max(0, vm.totals.intakes);
  const counts: Record<string, number> = {
    adopted: vm.totals.adopted,
    transferred: vm.totals.transferred,
    rto: vm.totals.rto,
    euthanized: vm.totals.euthanized,
    died: vm.totals.died,
    still: 0,
  };
  const placed =
    counts.adopted + counts.transferred + counts.rto + counts.euthanized + counts.died;
  counts.still = Math.max(0, intakes - placed);

  const tiles: string[] = [];
  for (const item of MOSAIC) {
    for (let i = 0; i < counts[item.key]; i += 1) tiles.push(item.key);
  }
  while (tiles.length < intakes) tiles.push("still");

  const gap = 6;
  const maxWidth = POSTER_WIDTH - 128;
  // Three rows, wider cells: use the column count needed to keep the week in
  // three rows and fill the page width, capped at a 64px tile.
  const cols = Math.max(12, Math.min(16, Math.ceil(intakes / 3)));
  const tile = Math.min(64, (maxWidth - (cols - 1) * gap) / cols);
  const gridW = cols * tile + (cols - 1) * gap;
  const x0 = (POSTER_WIDTH - gridW) / 2;
  const shown = Math.min(tiles.length, 48);
  const rows = Math.max(1, Math.ceil(shown / cols));
  const pawScale = tile / 54;

  for (let i = 0; i < shown; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = x0 + col * (tile + gap);
    const y = top + row * (tile + gap);
    const entry = MOSAIC.find((item) => item.key === tiles[i]) ?? MOSAIC[0];
    ctx.fillStyle = entry.color;
    ctx.beginPath();
    ctx.roundRect(x, y, tile, tile, Math.max(6, 7 * pawScale));
    ctx.fill();
    paw(
      ctx,
      x + tile / 2,
      y + tile / 2,
      entry.key === "still" ? INK_SOFT : "#fffaf0",
      pawScale
    );
  }

  const entries = MOSAIC.filter((item) => counts[item.key]).map((item) => ({
    color: item.color as string | null,
    text: `${t(item.label as MessageKey)} ${counts[item.key]}`,
  }));
  const extra = tiles.length - shown;
  if (extra > 0) entries.push({ color: null, text: t("poster.legend.more", { n: extra }) });

  let legendY = top + rows * (tile + gap) + 30;
  const legendGap = 26;
  ctx.font = `500 18px ${SANS}`;
  const measured = entries.map((entry) => {
    const textW = ctx.measureText(entry.text).width;
    return {
      ...entry,
      markerW: entry.color ? 20 : 0,
      width: (entry.color ? 20 : 0) + textW,
    };
  });

  const legendRows: Array<{ items: typeof measured; width: number }> = [];
  let row: typeof measured = [];
  let rowWidth = 0;
  for (const entry of measured) {
    const add = row.length ? legendGap + entry.width : entry.width;
    if (row.length && rowWidth + add > maxWidth) {
      legendRows.push({ items: row, width: rowWidth });
      row = [];
      rowWidth = 0;
    }
    rowWidth += row.length ? legendGap + entry.width : entry.width;
    row.push(entry);
  }
  if (row.length) legendRows.push({ items: row, width: rowWidth });

  for (const legendRow of legendRows) {
    let x = (POSTER_WIDTH - legendRow.width) / 2;
    for (const entry of legendRow.items) {
      if (entry.color) {
        ctx.fillStyle = entry.color;
        ctx.beginPath();
        ctx.rect(x, legendY - 12, 12, 12);
        ctx.fill();
      }
      ctx.fillStyle = INK_SOFT;
      ctx.fillText(entry.text, x + entry.markerW, legendY);
      x += entry.width + legendGap;
    }
    legendY += 26;
  }

  return { bottom: legendY + 24, width: gridW, x: x0 };
}

function drawWeekRibbon(
  ctx: CanvasRenderingContext2D,
  vm: GameViewModel,
  top: number,
  width: number,
  x0: number
): number {
  const history = vm.history.slice(0, 7);
  if (!history.length) return top + 44;
  const gap = 8;
  const dayW = (width - (history.length - 1) * gap) / history.length;
  const height = 58;

  history.forEach((day, index) => {
    const x = x0 + index * (dayW + gap);
    const moved = day.adopted + day.transferred + day.rto;
    ctx.fillStyle = index === history.length - 1 ? PAPER_2 : PAPER;
    ctx.strokeStyle = LINE;
    ctx.beginPath();
    ctx.roundRect(x, top, dayW, height, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK_SOFT;
    ctx.font = `700 13px ${SANS}`;
    ctx.textAlign = "center";
    ctx.fillText(
      vm.scenario.dayNamesShort[index] ?? (vm.scenario.dayNames[index] ?? "").slice(0, 3),
      x + dayW / 2,
      top + 18
    );
    ctx.fillStyle = INK;
    ctx.font = `700 28px ${SERIF}`;
    ctx.fillText(String(moved), x + dayW / 2, top + 44);
    ctx.textAlign = "left";
  });

  return top + height + 44;
}

function drawQr(
  ctx: CanvasRenderingContext2D,
  url: string,
  x: number,
  y: number,
  size: number
) {
  if (!url) return;
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  const count = qr.getModuleCount();
  const quiet = 3;
  const cell = size / (count + quiet * 2);
  ctx.fillStyle = "#fffaf0";
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = INK;
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (!qr.isDark(row, col)) continue;
      ctx.fillRect(x + (col + quiet) * cell, y + (row + quiet) * cell, cell, cell);
    }
  }
}

/**
 * The whole week on one 3:4 page. Used by the mobile report preview and by
 * "Save and Share", so what the player sees is what they share.
 */
export function drawReportPoster(
  ctx: CanvasRenderingContext2D,
  vm: GameViewModel,
  t: (key: MessageKey, params?: Record<string, string | number>) => string
): void {
  const report = vm.finalReport;
  if (!report) return;

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  drawCrest(ctx, t("stage.northWing"));

  ctx.fillStyle = INK;
  ctx.font = `700 46px ${SERIF}`;
  ctx.textAlign = "center";
  ctx.fillText(t("poster.masthead"), POSTER_WIDTH / 2, 110);
  ctx.textAlign = "left";

  // The QR lives in the empty top-right corner, so the poster can be shorter
  // without dropping the link to the game.
  const qrSize = 120;
  const qrX = POSTER_WIDTH - 64 - qrSize;
  const qrY = 40;
  drawQr(ctx, GAME_URL, qrX, qrY, qrSize);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  ctx.strokeRect(qrX + 0.5, qrY + 0.5, qrSize - 1, qrSize - 1);

  // The dateline row is deliberately gone: the masthead, crest and QR carry
  // the top of the page, and the headline gets the space instead.
  rule(ctx, 174);

  // Headline: shrink it until it holds on one line.
  const headlineSize = fitHeadline(ctx, report.headline, 952);
  ctx.fillStyle = INK;
  ctx.font = `700 ${headlineSize}px ${SERIF}`;
  ctx.textAlign = "center";
  ctx.fillText(report.headline, POSTER_WIDTH / 2, 250);

  ctx.fillStyle = INK_SOFT;
  ctx.font = `400 34px ${SERIF}`;
  ctx.textAlign = "center";
  let y = wrap(ctx, report.deck, POSTER_WIDTH / 2, 306, 952, 44);

  // The week in animals.
  ctx.fillStyle = RUST;
  ctx.font = `700 21px ${SANS}`;
  ctx.textAlign = "center";
  ctx.fillText(t("poster.weekIn", { n: vm.totals.intakes }), POSTER_WIDTH / 2, y + 30);
  ctx.textAlign = "left";
  const mosaic = drawMosaic(ctx, vm, y + 50, t);
  y = mosaic.bottom;

  // Seven-day shape, matched to the mosaic width.
  ctx.fillStyle = INK_SOFT;
  ctx.font = `700 21px ${SANS}`;
  ctx.textAlign = "center";
  ctx.fillText(t("poster.shape"), POSTER_WIDTH / 2, y);
  ctx.textAlign = "left";
  y = drawWeekRibbon(ctx, vm, y + 18, mosaic.width, mosaic.x);

  // Stats.
  ctx.fillStyle = INK_SOFT;
  ctx.font = `700 21px ${SANS}`;
  ctx.fillText(t("poster.yourWeek"), 64, y);
  const statsTop = y + 36;
  const colW = 436;
  const rowStep = 72;
  report.lines.forEach((line, index) => {
    const col = index % 2;
    const row = Math.floor(index / 2);
    const x = 64 + col * (colW + 48);
    const rowY = statsTop + row * rowStep;
    ctx.fillStyle = INK_SOFT;
    ctx.font = `600 20px ${SANS}`;
    ctx.fillText(line.label.toUpperCase(), x, rowY);
    ctx.fillStyle = INK;
    ctx.font = `700 42px ${SERIF}`;
    ctx.fillText(line.value, x, rowY + 40);
  });
  const statsRows = Math.ceil(report.lines.length / 2);
  const statsBottom = statsTop + statsRows * rowStep - 10;
  rule(ctx, statsBottom + 20);

  // Comparisons.
  const compareTop = statsBottom + 50;
  ctx.fillStyle = INK_SOFT;
  ctx.font = `700 21px ${SANS}`;
  ctx.fillText(t("poster.compare"), 64, compareTop);
  ctx.font = `600 14px ${SANS}`;
  ctx.textAlign = "right";
  ctx.fillText(t("poster.you"), 724, compareTop);
  ctx.fillText("2024", 952, compareTop);
  ctx.textAlign = "left";

  let rowY = compareTop + 38;
  for (const comparison of report.comparisons) {
    ctx.fillStyle = INK_SOFT;
    ctx.font = `500 22px ${SERIF}`;
    ctx.fillText(comparison.label, 64, rowY);
    ctx.fillStyle = INK;
    ctx.font = `700 36px ${SERIF}`;
    ctx.textAlign = "right";
    ctx.fillText(comparison.you, 724, rowY);
    ctx.fillStyle = INK_SOFT;
    ctx.font = `500 32px ${SERIF}`;
    ctx.fillText(comparison.real, 952, rowY);
    ctx.textAlign = "left";
    rule(ctx, rowY + 14);
    rowY += 44;
  }

  // The sources moved to the report DOM below the action buttons. The image
  // keeps only the QR and a quiet footer.
  ctx.fillStyle = INK_SOFT;
  ctx.font = `500 16px ${SANS}`;
  ctx.textAlign = "left";
  ctx.fillText(t("poster.footerLeft"), 64, POSTER_HEIGHT - 32);
  ctx.textAlign = "right";
  ctx.fillText(t("poster.footerRight"), POSTER_WIDTH - 64, POSTER_HEIGHT - 32);
  ctx.textAlign = "center";
  ctx.fillText(GAME_URL, POSTER_WIDTH / 2, POSTER_HEIGHT - 32);

  // A small rust accent, like a stamp.
  ctx.fillStyle = RUST;
  ctx.fillRect(64, 48, 8, 44);
}
