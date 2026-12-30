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

export async function lettersFor(all: string) {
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

/** Maha Shivaratri: a crescent moon and a trishul in the night sky, with a row of lamps. */
function shivaNight(g: CanvasRenderingContext2D) {
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#0b1f3f"); sky.addColorStop(1, "#14573b");
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  g.strokeStyle = "#f7b733"; g.lineWidth = 5; g.strokeRect(34, 34, W - 68, H - 68);
  g.fillStyle = "#fff7e6";
  for (let i = 0; i < 46; i++) { g.globalAlpha = 0.35 + (i % 5) * 0.12; g.beginPath(); g.arc(70 + ((i * 337) % 940), 70 + ((i * 211) % 600), 2 + (i % 3), 0, Math.PI * 2); g.fill(); }
  g.globalAlpha = 1;
  g.beginPath(); g.arc(800, 220, 92, 0.18 * Math.PI, 1.42 * Math.PI); g.arc(838, 188, 80, 1.33 * Math.PI, 0.27 * Math.PI, true); g.closePath(); g.fill();
  g.strokeStyle = "#f7b733"; g.lineCap = "round"; g.lineJoin = "round"; g.lineWidth = 20;
  g.beginPath(); g.moveTo(W / 2, 690); g.lineTo(W / 2, 240); g.stroke();
  g.lineWidth = 16; g.beginPath(); g.moveTo(W / 2 - 104, 262); g.bezierCurveTo(W / 2 - 128, 430, W / 2 - 40, 452, W / 2, 452); g.bezierCurveTo(W / 2 + 40, 452, W / 2 + 128, 430, W / 2 + 104, 262); g.stroke();
  g.fillStyle = "#f7b733";
  for (const [x, y, k] of [[W / 2, 158, 1.25], [W / 2 - 104, 196, 1], [W / 2 + 104, 196, 1]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 26 * k, y + 74 * k); g.lineTo(x, y + 98 * k); g.lineTo(x - 26 * k, y + 74 * k); g.closePath(); g.fill(); }
  g.fillStyle = "#c8402b"; g.beginPath(); g.moveTo(W / 2 - 46, 500); g.lineTo(W / 2 + 46, 500); g.lineTo(W / 2 - 46, 606); g.lineTo(W / 2 + 46, 606); g.closePath(); g.fill();
  for (let i = 0; i < 7; i++) {
    const x = 180 + i * 120, y = 755;
    g.fillStyle = "#ffd36b"; g.beginPath(); g.moveTo(x, y - 50); g.quadraticCurveTo(x + 20, y - 14, x, y - 4); g.quadraticCurveTo(x - 20, y - 14, x, y - 50); g.fill();
    g.fillStyle = "#c8402b"; g.beginPath(); g.arc(x, y, 34, 0, Math.PI); g.closePath(); g.fill();
  }
}

/** Ugadi: a toranam of mango leaves and marigolds, a kalasham with a coconut, and neem flowers beside it. */
function ugadiDoor(g: CanvasRenderingContext2D) {
  const leaf = (x: number, y: number, long: number, wide: number, turn: number, colour: string, vein = "rgba(255,255,255,.35)") => {
    g.save(); g.translate(x, y); g.rotate(turn);
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(wide, long * 0.25, wide * 0.8, long * 0.7, 0, long); g.bezierCurveTo(-wide * 0.8, long * 0.7, -wide, long * 0.25, 0, 0);
    g.fillStyle = colour; g.fill();
    g.strokeStyle = vein; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, 6); g.lineTo(0, long * 0.88); g.stroke();
    g.restore();
  };
  const marigold = (x: number, y: number, r: number) => {
    for (const [k, n, colour] of [[1, 12, "#f08a24"], [0.68, 10, "#f7b733"], [0.36, 7, "#ffd36b"]] as [number, number, string][]) {
      g.fillStyle = colour;
      for (let i = 0; i < n; i++) { const a = (i * 2 * Math.PI) / n; g.beginPath(); g.arc(x + Math.cos(a) * r * k * 0.72, y + Math.sin(a) * r * k * 0.72, r * 0.34, 0, Math.PI * 2); g.fill(); }
    }
  };
  const glow = g.createRadialGradient(W / 2, 520, 40, W / 2, 520, 460);
  glow.addColorStop(0, "rgba(255,211,107,.42)"); glow.addColorStop(1, "rgba(255,211,107,0)");
  g.fillStyle = glow; g.fillRect(37, 37, W - 74, 950);
  // the toranam: a string that dips twice, leaves hanging from it, a marigold between them
  const dip = (x: number) => 92 + 58 * Math.abs(Math.sin(((x - 60) / (W - 120)) * 2 * Math.PI));
  g.strokeStyle = "#ffd36b"; g.lineWidth = 6; g.beginPath(); g.moveTo(60, dip(60));
  for (let x = 60; x <= W - 60; x += 8) g.lineTo(x, dip(x));
  g.stroke();
  for (let i = 0; i < 16; i++) { const x = 90 + i * 60; leaf(x, dip(x), 118, 27, 0, i % 2 ? "#3f9b4f" : "#65b85a"); }
  for (let i = 0; i < 17; i++) { const x = 60 + i * 60; marigold(x, dip(x), 19); }
  // the kalasham
  const cx = W / 2;
  for (const [turn, long] of [[2.05, 150], [-2.05, 150], [2.45, 185], [-2.45, 185], [2.8, 200], [-2.8, 200]]) leaf(cx + Math.sin(-turn) * 26, 478, long, 40, turn, Math.abs(turn) > 2.4 ? "#4aa556" : "#2f8544");
  g.fillStyle = "#8a4b22"; g.beginPath(); g.ellipse(cx, 412, 62, 76, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#a5622f"; g.beginPath(); g.moveTo(cx - 24, 350); g.quadraticCurveTo(cx, 268, cx + 10, 262); g.quadraticCurveTo(cx + 12, 310, cx + 26, 352); g.closePath(); g.fill();
  g.strokeStyle = "rgba(255,230,190,.35)"; g.lineWidth = 3;
  for (const k of [-30, 0, 30]) { g.beginPath(); g.moveTo(cx + k * 0.4, 352); g.quadraticCurveTo(cx + k * 1.5, 412, cx + k * 0.7, 478); g.stroke(); }
  const brass = g.createLinearGradient(cx - 150, 0, cx + 150, 0);
  brass.addColorStop(0, "#c98a1b"); brass.addColorStop(0.38, "#ffe08a"); brass.addColorStop(1, "#b97712");
  g.fillStyle = brass;
  g.beginPath(); g.roundRect(cx - 92, 470, 184, 26, 13); g.fill();
  g.beginPath(); g.moveTo(cx - 66, 494); g.lineTo(cx + 66, 494); g.lineTo(cx + 74, 530); g.lineTo(cx - 74, 530); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(cx - 74, 526); g.bezierCurveTo(cx - 190, 570, cx - 170, 720, cx - 70, 744); g.lineTo(cx + 70, 744); g.bezierCurveTo(cx + 170, 720, cx + 190, 570, cx + 74, 526); g.closePath(); g.fill();
  g.beginPath(); g.roundRect(cx - 88, 740, 176, 22, 11); g.fill();
  g.fillStyle = "#c8402b"; g.beginPath(); g.arc(cx, 640, 21, 0, Math.PI * 2); g.fill();
  for (let i = -5; i <= 5; i++) if (i) { g.fillStyle = i % 2 ? "#fff7e6" : "#c8402b"; g.beginPath(); g.arc(cx + i * 26, 640 - Math.abs(i) * 5, i % 2 ? 7 : 9, 0, Math.PI * 2); g.fill(); }
  // neem: a sprig on each side with small white flowers
  for (const side of [-1, 1]) {
    g.save(); g.translate(cx + side * 330, 752); g.scale(side, 1);
    g.strokeStyle = "#8fcf7a"; g.lineWidth = 6; g.beginPath(); g.moveTo(-60, 0); g.quadraticCurveTo(-10, -170, 60, -300); g.stroke();
    for (let i = 0; i < 6; i++) { const k = i / 6, x = -60 + 120 * k + Math.sin(k * 3) * -8, y = -300 * k - 18; leaf(x, y, 92 - i * 6, 17, 2.1, "#5fae55"); leaf(x, y, 92 - i * 6, 17, -2.0, "#7cc46b"); }
    leaf(60, -296, 60, 14, 3.4, "#7cc46b");
    for (const [x, y] of [[-96, -40], [-70, -66], [-112, -78], [92, -150], [112, -186], [76, -192], [-24, -262], [-46, -236], [6, -286]]) {
      g.fillStyle = "#ffffff"; for (let i = 0; i < 5; i++) { const a = (i * 2 * Math.PI) / 5; g.beginPath(); g.arc(x + Math.cos(a) * 9, y + Math.sin(a) * 9, 6.5, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = "#f7b733"; g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }
}

export type Festival = "sankranti" | "shivaratri" | "ugadi";

export async function drawCard(text: { hello: string; line: string; from: string; town: string; site: string }, festival: Festival = "sankranti"): Promise<HTMLCanvasElement> {
  await lettersFor(Object.values(text).join(" "));
  const [c, g] = ground();
  if (festival === "shivaratri") shivaNight(g);
  else if (festival === "ugadi") ugadiDoor(g);
  else {
    kite(g, 160, 165, 66, -0.35, "#e4577a", "#f7b733");
    kite(g, 925, 150, 58, 0.4, "#7ad3a8", "#fff7e6");
    muggu(g, W / 2, 440, 1.18);
  }
  g.fillStyle = "#ffffff";
  g.font = FONT(800, 74);
  let y = wrapText(g, text.hello, W / 2, 870, 920, 92, 2);
  g.font = FONT(400, 38); g.fillStyle = "#d9f2e6";
  y = wrapText(g, text.line, W / 2, y + 2, festival !== "sankranti" && g.measureText(text.line).width > 860 ? 700 : 860, 56, 2); // no single word on the last line
  if (text.from) {
    g.font = FONT(700, 48); g.fillStyle = "#ffd36b";
    fitText(g, text.from, W / 2, Math.max(y + 34, 1165), 900);
  }
  g.font = FONT(400, 30); g.fillStyle = "#bfe3d5";
  g.fillText(`${text.town} · ${text.site}`, W / 2, 1262);
  return c;
}
