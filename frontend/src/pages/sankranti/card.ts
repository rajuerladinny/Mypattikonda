import { ensureFonts, fitText, loadImage, wrapText } from "../../canvasUtil";

/* The Sankranti greeting picture, drawn on the phone: a muggu on green ground, two kites, the greeting and the family's
   name. The name is never sent to the server. */
const FONT = (weight: number, px: number) =>
  `${weight} ${px}px "DM Sans Variable", "Noto Sans Telugu Variable", "Noto Sans Kannada Variable", system-ui, sans-serif`;
const W = 1080, H = 1350;

/** The muggu's rings of petals, from the outside in: how many, distance from the middle, length, width, colour. */
export const RINGS: [number, number, number, number, string][] = [
  [16, 225, 82, 30, "#fff7e6"], [16, 168, 62, 26, "#f7b733"], [8, 112, 92, 40, "#e4577a"], [8, 74, 60, 28, "#fff7e6"], [8, 40, 40, 17, "#7ad3a8"],
];

function muggu(g: CanvasRenderingContext2D, cx: number, cy: number, scale: number) {
  g.save();
  g.translate(cx, cy);
  g.scale(scale, scale);
  for (const [n, at, long, wide, colour] of RINGS) {
    for (let i = 0; i < n; i++) {
      g.save();
      g.rotate((i * 2 * Math.PI) / n);
      g.beginPath();
      g.ellipse(0, -at, wide / 2, long / 2, 0, 0, Math.PI * 2);
      g.fillStyle = colour;
      g.globalAlpha = 0.92;
      g.fill();
      g.beginPath();
      g.arc(0, -(at + long / 2 + 12), 4.5, 0, Math.PI * 2);
      g.fillStyle = "#ffffff";
      g.fill();
      g.restore();
    }
  }
  g.beginPath(); g.arc(0, 0, 17, 0, Math.PI * 2); g.fillStyle = "#f7b733"; g.fill();
  g.restore();
}

function kite(g: CanvasRenderingContext2D, x: number, y: number, size: number, turn: number, a: string, b: string) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.strokeStyle = "rgba(255,255,255,.6)"; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, size); g.bezierCurveTo(size * 0.7, size * 1.6, -size * 0.7, size * 2, size * 0.2, size * 2.7); g.stroke();
  const half = (side: number, colour: string) => {
    g.beginPath(); g.moveTo(0, -size); g.lineTo(side * size * 0.75, 0); g.lineTo(0, size); g.closePath(); g.fillStyle = colour; g.fill();
  };
  half(-1, a); half(1, b);
  g.restore();
}

async function lettersFor(all: string) {
  // The page fetches these letters only once it shows that language; the picture can't be redrawn later, so it waits.
  if (/[\u0C00-\u0C7F]/.test(all)) await import("../../fonts/telugu.css").catch(() => undefined);
  if (/[\u0C80-\u0CFF]/.test(all)) await import("../../fonts/kannada.css").catch(() => undefined);
  await ensureFonts();
  await Promise.all([400, 700, 800].map((w) => document.fonts.load(FONT(w, 40), all))).catch(() => undefined);
}

function ground(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#0a3b34"); bg.addColorStop(1, "#14695a");
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.strokeStyle = "#f7b733"; g.lineWidth = 5; g.strokeRect(34, 34, W - 68, H - 68);
  g.textAlign = "center";
  return [c, g];
}

/** The winning photo with the name and votes, for everyone to share after the contest. */
export async function drawWinner(photo: string, text: { title: string; name: string; votes: string; town: string; site: string }): Promise<HTMLCanvasElement> {
  await lettersFor(Object.values(text).join(" "));
  const [c, g] = ground(), size = 800, x = (W - size) / 2, y = 190;
  g.fillStyle = "#ffd36b"; g.font = FONT(800, 60);
  fitText(g, text.title, W / 2, 140, 920);
  const img = await loadImage(photo);
  g.save();
  g.beginPath(); g.roundRect(x, y, size, size, 36); g.clip();
  if (img) { // the middle of the photo, filling the square
    const s = Math.max(size / img.width, size / img.height);
    g.drawImage(img, W / 2 - (img.width * s) / 2, y + size / 2 - (img.height * s) / 2, img.width * s, img.height * s);
  } else { g.fillStyle = "#0c3324"; g.fillRect(x, y, size, size); muggu(g, W / 2, y + size / 2, 1.3); }
  g.restore();
  g.fillStyle = "#ffffff"; g.font = FONT(800, 66);
  fitText(g, text.name, W / 2, 1090, 900);
  g.fillStyle = "#d9f2e6"; g.font = FONT(700, 42);
  g.fillText(text.votes, W / 2, 1160);
  g.font = FONT(400, 30); g.fillStyle = "#bfe3d5";
  g.fillText(`${text.town} · ${text.site}`, W / 2, 1262);
  return c;
}

export async function drawCard(text: { hello: string; line: string; from: string; town: string; site: string }): Promise<HTMLCanvasElement> {
  await lettersFor(Object.values(text).join(" "));
  const [c, g] = ground();
  kite(g, 160, 165, 66, -0.35, "#e4577a", "#f7b733");
  kite(g, 925, 150, 58, 0.4, "#7ad3a8", "#fff7e6");
  muggu(g, W / 2, 440, 1.18);
  g.fillStyle = "#ffffff";
  g.font = FONT(800, 74);
  let y = wrapText(g, text.hello, W / 2, 870, 920, 92, 2);
  g.font = FONT(400, 38); g.fillStyle = "#d9f2e6";
  y = wrapText(g, text.line, W / 2, y + 2, 860, 56, 2);
  if (text.from) {
    g.font = FONT(700, 48); g.fillStyle = "#ffd36b";
    fitText(g, text.from, W / 2, Math.max(y + 34, 1165), 900);
  }
  g.font = FONT(400, 30); g.fillStyle = "#bfe3d5";
  g.fillText(`${text.town} · ${text.site}`, W / 2, 1262);
  return c;
}
