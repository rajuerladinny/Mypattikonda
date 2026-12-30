import { fitText } from "../../canvasUtil";
import { lettersFor } from "../sankranti/card";

/* A student's own exam timetable as a picture for WhatsApp or the wall, drawn on the phone. */
const FONT = (weight: number, px: number) =>
  `${weight} ${px}px "DM Sans Variable", "Noto Sans Telugu Variable", "Noto Sans Kannada Variable", system-ui, sans-serif`;

export async function drawExams(x: { title: string; name: string; rows: { day: string; subject: string; time: string }[]; note: string; site: string }): Promise<HTMLCanvasElement> {
  await lettersFor([x.title, x.name, x.note, ...x.rows.flatMap((r) => [r.day, r.subject, r.time])].join(" "));
  const W = 1080, ROW = 118, TOP = 250, H = Math.max(1080, TOP + x.rows.length * ROW + 170);
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = "#f3faf6"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#14573b"; g.fillRect(0, 0, W, 200);
  g.textAlign = "center"; g.textBaseline = "alphabetic";
  g.fillStyle = "#fff"; g.font = FONT(800, 58); fitText(g, x.title, W / 2, x.name ? 92 : 122, 980);
  if (x.name) { g.fillStyle = "#ffd36b"; g.font = FONT(700, 42); fitText(g, x.name, W / 2, 158, 980); }
  x.rows.forEach((r, i) => {
    const y = TOP + i * ROW;
    g.fillStyle = "#fff"; g.beginPath(); g.roundRect(50, y - 14, W - 100, ROW - 16, 20); g.fill();
    g.fillStyle = "#14573b"; g.beginPath(); g.roundRect(50, y - 14, 14, ROW - 16, [20, 0, 0, 20]); g.fill();
    g.textAlign = "left";
    g.fillStyle = "#115950"; g.font = FONT(700, 34); fitText(g, r.day, 92, y + 48, 300);
    g.fillStyle = "#1c1917"; g.font = FONT(700, 38); fitText(g, r.subject, 410, y + 34, 590);
    g.fillStyle = "#57534e"; g.font = FONT(400, 28); fitText(g, r.time, 410, y + 74, 590);
  });
  g.textAlign = "center"; g.fillStyle = "#57534e"; g.font = FONT(400, 28); fitText(g, x.note, W / 2, H - 92, 980);
  g.fillStyle = "#14573b"; g.font = FONT(700, 30); g.fillText(x.site, W / 2, H - 44);
  return c;
}
