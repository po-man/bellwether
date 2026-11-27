import type { GameViewModel } from "../contracts";
import qrcode from "qrcode-generator";
import { GAME_URL, GAME_URL_DISPLAY } from "./config";

export const POSTER_WIDTH = 1080;
export const POSTER_HEIGHT = 1920;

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
const SERIF = "Iowan Old Style, Palatino, Georgia, serif";
const SANS = "'Avenir Next', 'Segoe UI', sans-serif";

const MOSAIC = [
  { key: "adopted", label: "adopted", color: RUST },
  { key: "transferred", label: "transferred", color: SAGE },
  { key: "rto", label: "to owner", color: BLUE },
  { key: "euthanized", label: "euthanised", color: INK },
  { key: "died", label: "died", color: GREY },
  { key: "still", label: "still here", color: PAPER_3 },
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

function paw(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y + 3, 4.5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - 5, y - 2, 2.2, 0, Math.PI * 2);
  ctx.arc(x, y - 4, 2.2, 0, Math.PI * 2);
  ctx.arc(x + 5, y - 2, 2.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawCrest(ctx: CanvasRenderingContext2D) {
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
  ctx.fillText("NORTH WING", 124, 132);
  ctx.textAlign = "left";
}

function drawMosaic(ctx: CanvasRenderingContext2D, vm: GameViewModel, top: number): number {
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

  const cols = 12;
  const tile = 54;
  const gap = 6;
  const gridW = cols * tile + (cols - 1) * gap;
  const x0 = (POSTER_WIDTH - gridW) / 2;
  const shown = Math.min(tiles.length, 48);
  const rows = Math.max(1, Math.ceil(shown / cols));
  for (let i = 0; i < shown; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = x0 + col * (tile + gap);
    const y = top + row * (tile + gap);
    const entry = MOSAIC.find((item) => item.key === tiles[i]) ?? MOSAIC[0];
    ctx.fillStyle = entry.color;
    ctx.beginPath();
    ctx.roundRect(x, y, tile, tile, 7);
    ctx.fill();
    paw(
      ctx,
      x + tile / 2,
      y + tile / 2,
      entry.key === "still" ? INK_SOFT : "#fffaf0"
    );
  }

  const entries = MOSAIC.filter((item) => counts[item.key]).map((item) => ({
    color: item.color as string | null,
    text: `${item.label} ${counts[item.key]}`,
  }));
  const extra = tiles.length - shown;
  if (extra > 0) entries.push({ color: null, text: `+${extra} more` });

  let legendY = top + rows * (tile + gap) + 30;
  const legendGap = 26;
  const maxW = POSTER_WIDTH - 128;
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
    if (row.length && rowWidth + add > maxW) {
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

  return legendY + 24;
}

function drawWeekRibbon(ctx: CanvasRenderingContext2D, vm: GameViewModel, top: number): number {
  const history = vm.history.slice(0, 7);
  const width = 128;
  const gap = 8;
  const totalW = history.length * width + Math.max(0, history.length - 1) * gap;
  const x0 = (POSTER_WIDTH - totalW) / 2;
  const height = 58;

  history.forEach((day, index) => {
    const x = x0 + index * (width + gap);
    const moved = day.adopted + day.transferred + day.rto;
    ctx.fillStyle = index === history.length - 1 ? PAPER_2 : PAPER;
    ctx.strokeStyle = LINE;
    ctx.beginPath();
    ctx.roundRect(x, top, width, height, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK_SOFT;
    ctx.font = `700 13px ${SANS}`;
    ctx.textAlign = "center";
    ctx.fillText((vm.scenario.dayNames[index] ?? "").slice(0, 3).toUpperCase(), x + width / 2, top + 18);
    ctx.fillStyle = INK;
    ctx.font = `700 28px ${SERIF}`;
    ctx.fillText(String(moved), x + width / 2, top + 44);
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

function drawSourceCell(
  ctx: CanvasRenderingContext2D,
  labelText: string,
  value: string,
  x: number,
  y: number,
  maxWidth: number
) {
  ctx.fillStyle = INK_SOFT;
  ctx.font = `600 17px ${SANS}`;
  ctx.fillText(labelText.toUpperCase(), x, y);
  ctx.fillStyle = INK;
  ctx.font = `400 21px ${SERIF}`;
  return wrap(ctx, value, x, y + 26, maxWidth, 25);
}

/**
 * The whole week on one 9:16 page. Used by the mobile report preview and by
 * "Save and Share", so what the player sees is what they share.
 */
export function drawReportPoster(ctx: CanvasRenderingContext2D, vm: GameViewModel): void {
  const report = vm.finalReport;
  if (!report) return;

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  drawCrest(ctx);

  ctx.fillStyle = INK;
  ctx.font = `700 46px ${SERIF}`;
  ctx.textAlign = "center";
  ctx.fillText("THE BELLWETHER LEDGER", POSTER_WIDTH / 2, 84);
  ctx.textAlign = "left";

  // The dateline row is deliberately gone: the masthead and crest carry the
  // top of the page, and the headline gets the space instead.
  rule(ctx, 152);

  // Headline: shrink it until it holds on one line.
  const headlineSize = fitHeadline(ctx, report.headline, 952);
  ctx.fillStyle = INK;
  ctx.font = `700 ${headlineSize}px ${SERIF}`;
  ctx.fillText(report.headline, 64, 220);

  ctx.fillStyle = INK_SOFT;
  ctx.font = `400 34px ${SERIF}`;
  let y = wrap(ctx, report.deck, 64, 278, 952, 46);

  // The week in animals.
  ctx.fillStyle = RUST;
  ctx.font = `700 21px ${SANS}`;
  ctx.fillText(`THE WEEK IN ${vm.totals.intakes} ANIMALS`, 64, y + 54);
  y = drawMosaic(ctx, vm, y + 76);

  // Seven-day shape.
  ctx.fillStyle = INK_SOFT;
  ctx.font = `700 21px ${SANS}`;
  ctx.fillText("THE SHAPE OF THE WEEK", 64, y);
  y = drawWeekRibbon(ctx, vm, y + 18);

  // Stats.
  ctx.fillStyle = INK_SOFT;
  ctx.font = `700 21px ${SANS}`;
  ctx.fillText("YOUR WEEK", 64, y);
  const statsTop = y + 36;
  const colW = 436;
  const rowStep = 76;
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
    ctx.fillText(line.value, x, rowY + 46);
  });
  const statsRows = Math.ceil(report.lines.length / 2);
  const statsBottom = statsTop + statsRows * rowStep - 10;
  rule(ctx, statsBottom + 20);

  // Comparisons.
  const compareTop = statsBottom + 58;
  ctx.fillStyle = INK_SOFT;
  ctx.font = `700 21px ${SANS}`;
  ctx.fillText("YOU / THE 2024 RECORDS", 64, compareTop);
  ctx.font = `600 14px ${SANS}`;
  ctx.textAlign = "right";
  ctx.fillText("YOU", 724, compareTop);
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
    rowY += 52;
  }

  // Sources, QR link, caveat and footer.
  const boxTop = rowY + 20;
  const boxHeight = POSTER_HEIGHT - boxTop - 94;
  ctx.fillStyle = PAPER_2;
  ctx.strokeStyle = LINE;
  ctx.beginPath();
  ctx.roundRect(64, boxTop, POSTER_WIDTH - 128, boxHeight, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = INK_SOFT;
  ctx.font = `700 17px ${SANS}`;
  ctx.fillText("THE NUMBERS BEHIND THE WEEK", 88, boxTop + 32);

  const sourceTop = boxTop + 60;
  const leftX = 88;
  const rightX = 424;
  const sourceColW = 300;
  const sources = report.sources;
  const row1Bottom = Math.max(
    sources[0] ? drawSourceCell(ctx, sources[0].label, sources[0].value, leftX, sourceTop, sourceColW) : sourceTop,
    sources[1] ? drawSourceCell(ctx, sources[1].label, sources[1].value, rightX, sourceTop, sourceColW) : sourceTop
  );
  const row2Top = row1Bottom + 12;
  const row2Bottom = Math.max(
    sources[2] ? drawSourceCell(ctx, sources[2].label, sources[2].value, leftX, row2Top, sourceColW) : row2Top,
    sources[3] ? drawSourceCell(ctx, sources[3].label, sources[3].value, rightX, row2Top, sourceColW) : row2Top
  );
  const methodBottom = sources[4]
    ? drawSourceCell(ctx, sources[4].label, sources[4].value, leftX, row2Bottom + 12, 904)
    : row2Bottom;

  const qrSize = 160;
  const qrX = POSTER_WIDTH - 64 - qrSize - 24;
  const qrY = boxTop + 50;
  drawQr(ctx, GAME_URL, qrX, qrY, qrSize);
  ctx.fillStyle = RUST;
  ctx.font = `700 11px ${SANS}`;
  ctx.fillText("PLAY THE WEEK", qrX, qrY + qrSize + 24);
  ctx.fillStyle = INK_SOFT;
  ctx.font = `500 10px ${SANS}`;
  const qrBottom = wrap(ctx, GAME_URL_DISPLAY, qrX, qrY + qrSize + 42, qrSize, 13);

  // Keep the caveat clear of the QR caption on the right.
  ctx.fillStyle = INK_SOFT;
  ctx.font = `italic 21px ${SERIF}`;
  wrap(ctx, report.caveat, 88, Math.max(methodBottom + 12, qrBottom + 8), 904, 25);

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, POSTER_HEIGHT - 84);
  ctx.lineTo(POSTER_WIDTH - 64, POSTER_HEIGHT - 84);
  ctx.stroke();
  ctx.fillStyle = INK_SOFT;
  ctx.font = `500 16px ${SANS}`;
  ctx.fillText("BELLWETHER · SEVEN DAYS", 64, POSTER_HEIGHT - 48);
  ctx.textAlign = "right";
  ctx.fillText("FICTIONAL CITY · REAL ARITHMETIC", POSTER_WIDTH - 64, POSTER_HEIGHT - 48);
  ctx.textAlign = "left";

  // A small rust accent, like a stamp.
  ctx.fillStyle = RUST;
  ctx.fillRect(64, 48, 8, 44);
}
