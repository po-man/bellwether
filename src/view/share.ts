import type { GameViewModel } from "../contracts";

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

/**
 * The share card is the front page of the week. 1200×630, paper, ink, one
 * number that makes the point.
 */
export function downloadFrontPage(vm: GameViewModel): void {
  const report = vm.finalReport;
  if (!report) return;
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.fillStyle = "#f3ebdd";
  ctx.fillRect(0, 0, 1200, 630);
  ctx.fillStyle = "#e9deca";
  ctx.fillRect(0, 0, 1200, 96);
  ctx.fillStyle = "#211d19";
  ctx.fillRect(0, 96, 1200, 3);
  ctx.fillRect(0, 606, 1200, 3);

  ctx.fillStyle = "#211d19";
  ctx.font = "700 18px 'Avenir Next', 'Segoe UI', sans-serif";
  ctx.fillText("THE BELLWETHER LEDGER", 48, 40);
  ctx.font = "500 12px 'Avenir Next', 'Segoe UI', sans-serif";
  ctx.fillStyle = "#4a4239";
  ctx.fillText("THE WEEK IN THE NORTH WING", 48, 62);
  ctx.textAlign = "right";
  ctx.fillText(`SEED ${vm.seed}`, 1152, 40);
  ctx.fillText(`${vm.maxDays} DAYS · ONE SHELTER`, 1152, 62);
  ctx.textAlign = "left";

  ctx.fillStyle = "#211d19";
  ctx.font = "700 54px 'Iowan Old Style', 'Palatino', Georgia, serif";
  let y = wrap(ctx, report.headline, 48, 186, 720, 60);
  ctx.font = "400 19px 'Iowan Old Style', 'Palatino', Georgia, serif";
  ctx.fillStyle = "#4a4239";
  y = wrap(ctx, report.deck, 48, y + 14, 640, 27);

  // Stat block.
  ctx.fillStyle = "#c4552d";
  ctx.fillRect(760, 140, 4, 220);
  ctx.fillStyle = "#211d19";
  ctx.font = "700 13px 'Avenir Next', 'Segoe UI', sans-serif";
  const lines = report.lines.slice(0, 6);
  lines.forEach((line, i) => {
    const top = 162 + i * 34;
    ctx.fillStyle = "#4a4239";
    ctx.font = "500 12px 'Avenir Next', 'Segoe UI', sans-serif";
    ctx.fillText(line.label.toUpperCase(), 790, top);
    ctx.fillStyle = "#211d19";
    ctx.font = "700 20px 'Iowan Old Style', 'Palatino', Georgia, serif";
    ctx.fillText(line.value, 1030, top + 1);
  });

  // Comparison strip.
  ctx.fillStyle = "#f3ebdd";
  ctx.fillRect(48, 440, 1104, 92);
  ctx.strokeStyle = "#dccdb2";
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 440, 1104, 92);
  const comp = report.comparisons[0];
  if (comp) {
    ctx.fillStyle = "#4a4239";
    ctx.font = "500 12px 'Avenir Next', 'Segoe UI', sans-serif";
    ctx.fillText(comp.label.toUpperCase(), 72, 470);
    ctx.fillStyle = "#211d19";
    ctx.font = "700 34px 'Iowan Old Style', 'Palatino', Georgia, serif";
    ctx.fillText(comp.you, 72, 510);
    ctx.font = "500 14px 'Avenir Next', 'Segoe UI', sans-serif";
    ctx.fillStyle = "#4a4239";
    ctx.fillText(`THE 2024 RECORDS: ${comp.real}`, 210, 506);
  }
  ctx.fillStyle = "#4a4239";
  ctx.font = "400 13px 'Avenir Next', 'Segoe UI', sans-serif";
  ctx.fillText(
    `Bellwether is fictional. The arithmetic is not. ${vm.archive.meta.matched.toLocaleString()} matched records, ${vm.archive.meta.window}.`,
    48,
    560
  );
  ctx.fillStyle = "#211d19";
  ctx.font = "600 13px 'Avenir Next', 'Segoe UI', sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("BELLWETHER", 1152, 560);
  ctx.textAlign = "left";

  // Small paper grain.
  ctx.globalAlpha = 0.05;
  for (let i = 0; i < 1800; i += 1) {
    ctx.fillStyle = i % 2 ? "#211d19" : "#ffffff";
    ctx.fillRect(Math.random() * 1200, Math.random() * 630, 1, 1);
  }
  ctx.globalAlpha = 1;

  const link = document.createElement("a");
  link.download = `bellwether-week-${vm.seed}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
