import type { GameViewModel } from "../contracts";

export const POSTER_WIDTH = 1080;
export const POSTER_HEIGHT = 1920;

const PAPER = "#f3ebdd";
const PAPER_2 = "#e9deca";
const INK = "#211d19";
const INK_SOFT = "#4a4239";
const RUST = "#c4552d";
const LINE = "rgba(33, 29, 25, 0.22)";

const SERIF = "Iowan Old Style, Palatino, Georgia, serif";
const SANS = "'Avenir Next', 'Segoe UI', sans-serif";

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
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y);
      y += lineHeight;
      line = word;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, y);
  return y + lineHeight;
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number) {
  ctx.font = `600 15px ${SANS}`;
  ctx.fillStyle = INK_SOFT;
  ctx.fillText(text.toUpperCase(), x, y);
}

/**
 * The whole week on one 9:16 page. Used by the mobile report preview and by
 * "Save the front page", so what the player sees is what they share.
 */
export function drawReportPoster(ctx: CanvasRenderingContext2D, vm: GameViewModel): void {
  const report = vm.finalReport;
  if (!report) return;

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  // Masthead.
  ctx.fillStyle = INK;
  ctx.font = `700 54px ${SERIF}`;
  ctx.textAlign = "center";
  ctx.fillText("THE BELLWETHER LEDGER", POSTER_WIDTH / 2, 104);
  ctx.textAlign = "left";

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(72, 126);
  ctx.lineTo(POSTER_WIDTH - 72, 126);
  ctx.moveTo(72, 132);
  ctx.lineTo(POSTER_WIDTH - 72, 132);
  ctx.stroke();

  ctx.fillStyle = INK_SOFT;
  ctx.font = `500 17px ${SANS}`;
  ctx.fillText(`WEEK ${vm.day} / ${vm.maxDays}  ·  ${vm.scenario.city.toUpperCase()}`, 72, 162);
  ctx.textAlign = "right";
  ctx.fillText(`SEED ${vm.seed}`, POSTER_WIDTH - 72, 162);
  ctx.textAlign = "left";

  // Headline and deck.
  ctx.fillStyle = INK;
  ctx.font = `700 82px ${SERIF}`;
  let y = wrap(ctx, report.headline, 72, 252, 936, 88);

  ctx.fillStyle = INK_SOFT;
  ctx.font = `400 31px ${SERIF}`;
  y = wrap(ctx, report.deck, 72, y + 16, 936, 40);

  // Stats.
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(72, y + 18);
  ctx.lineTo(POSTER_WIDTH - 72, y + 18);
  ctx.stroke();

  label(ctx, "Your week", 72, y + 62);
  const statsTop = y + 92;
  const colW = 432;
  report.lines.forEach((line, index) => {
    const col = index % 2;
    const row = Math.floor(index / 2);
    const x = 72 + col * (colW + 48);
    const rowY = statsTop + row * 70;
    label(ctx, line.label, x, rowY);
    ctx.fillStyle = INK;
    ctx.font = `700 33px ${SERIF}`;
    ctx.fillText(line.value, x, rowY + 36);
  });

  const statsBottom = statsTop + 4 * 70 - 10;
  ctx.strokeStyle = LINE;
  ctx.beginPath();
  ctx.moveTo(72, statsBottom + 24);
  ctx.lineTo(POSTER_WIDTH - 72, statsBottom + 24);
  ctx.stroke();

  // Comparisons.
  const compareTop = statsBottom + 76;
  label(ctx, "You / the 2024 records", 72, compareTop);
  ctx.fillStyle = INK_SOFT;
  ctx.font = `600 14px ${SANS}`;
  ctx.textAlign = "right";
  ctx.fillText("YOU", 706, compareTop);
  ctx.fillText("2024", 932, compareTop);
  ctx.textAlign = "left";

  let rowY = compareTop + 48;
  for (const comparison of report.comparisons) {
    ctx.fillStyle = INK_SOFT;
    ctx.font = `500 18px ${SERIF}`;
    ctx.fillText(comparison.label, 72, rowY);
    ctx.fillStyle = INK;
    ctx.font = `700 29px ${SERIF}`;
    ctx.textAlign = "right";
    ctx.fillText(comparison.you, 706, rowY);
    ctx.fillStyle = INK_SOFT;
    ctx.font = `500 26px ${SERIF}`;
    ctx.fillText(comparison.real, 932, rowY);
    ctx.textAlign = "left";
    ctx.strokeStyle = LINE;
    ctx.beginPath();
    ctx.moveTo(72, rowY + 14);
    ctx.lineTo(POSTER_WIDTH - 72, rowY + 14);
    ctx.stroke();
    rowY += 52;
  }

  // Sources and caveat.
  const boxTop = rowY + 34;
  const boxHeight = POSTER_HEIGHT - boxTop - 132;
  ctx.fillStyle = PAPER_2;
  ctx.strokeStyle = LINE;
  ctx.beginPath();
  ctx.roundRect(72, boxTop, POSTER_WIDTH - 144, boxHeight, 8);
  ctx.fill();
  ctx.stroke();

  label(ctx, "The numbers behind the week", 96, boxTop + 38);
  let sourceY = boxTop + 76;
  for (const source of report.sources) {
    ctx.fillStyle = INK_SOFT;
    ctx.font = `600 14px ${SANS}`;
    ctx.fillText(source.label.toUpperCase(), 96, sourceY);
    ctx.fillStyle = INK;
    ctx.font = `400 18px ${SERIF}`;
    const next = wrap(ctx, source.value, 272, sourceY, 724, 22);
    sourceY = Math.max(sourceY + 34, next + 10);
  }

  ctx.fillStyle = INK_SOFT;
  ctx.font = `italic 16px ${SERIF}`;
  wrap(ctx, report.caveat, 96, Math.min(sourceY + 8, boxTop + boxHeight - 58), 840, 21);

  // Footer.
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(72, POSTER_HEIGHT - 92);
  ctx.lineTo(POSTER_WIDTH - 72, POSTER_HEIGHT - 92);
  ctx.stroke();
  ctx.fillStyle = INK_SOFT;
  ctx.font = `500 16px ${SANS}`;
  ctx.fillText("BELLWETHER · SEVEN DAYS", 72, POSTER_HEIGHT - 54);
  ctx.textAlign = "right";
  ctx.fillText("FICTIONAL CITY · REAL ARITHMETIC", POSTER_WIDTH - 72, POSTER_HEIGHT - 54);
  ctx.textAlign = "left";

  // A small rust accent, like a stamp.
  ctx.fillStyle = RUST;
  ctx.fillRect(72, 54, 8, 44);
}
