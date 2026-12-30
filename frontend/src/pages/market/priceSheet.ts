import { PDFDocument, PDFName, PDFString } from "pdf-lib";
import { ensureFonts, FONT } from "../../canvasUtil";
import { type T3 } from "../../components/useT3";
import { inr } from "../../util";
import { type MarketPage, PER_SHORT } from "./data";

// The browser shapes the local scripts using the site's own fonts. Load the PDF writer only on request.
export async function downloadSheet(d: MarketPage, date: string, url: string, say: (t: T3) => string) {
  const rows = d.crops.filter((x) => x.date === date && x.source);
  if (!rows.length) return;
  await ensureFonts();
  await document.fonts.load('700 28px "Noto Sans Kannada Variable"', "ಬೆಲೆ");
  const canvas = document.createElement("canvas");
  canvas.width = 1240;
  canvas.height = 1754;
  const ctx = canvas.getContext("2d")!;
  const green = "#104e39", ink = "#17372b";
  function block(y: number, height: number, color: string) {
    ctx.fillStyle = color;
    ctx.fillRect(0, y, canvas.width, height);
  }
  function text(s: string, x: number, y: number, size: number, width: number, color = ink, weight = 700) {
    ctx.font = FONT(weight, size).replace("system-ui", '"Noto Sans Kannada Variable", system-ui');
    ctx.fillStyle = color;
    ctx.fillText(s, x, y, width);
  }
  block(0, canvas.height, "#fff");
  block(0, 258, green);
  text("MANA OORU    /    " + say(["MARKET REPORT", "మార్కెట్ నివేదిక", "ಮಾರುಕಟ್ಟೆ ವರದಿ"]), 68, 68, 27, 760, "#fcda84");
  text(date, 916, 68, 32, 266, "#fff");
  text(say(d.market.name), 64, 150, 64, 1110, "#fff", 800);
  text(say(d.market.rythu ? ["Farmers’ market", "రైతు బజారు", "ರೈತ ಮಾರುಕಟ್ಟೆ"] : ["Wholesale rates", "టోకు ధరలు", "ಸಗಟು ಬೆಲೆಗಳು"]), 68, 213, 31, 1090, "#fff");
  block(258, 78, "#fde6aa");
  const headers: T3[] = [["Crop", "పంట", "ಬೆಳೆ"], ["Rate", "ధర", "ಬೆಲೆ"], ["Range", "పరిధి", "ವ್ಯಾಪ್ತಿ"], ["Basis", "విధానం", "ವಿಧಾನ"]];
  headers.forEach((h, i) => text(say(h), [68, 412, 680, 964][i], 308, 27, 210));
  const rowHeight = Math.min(104, Math.floor(1120 / rows.length));
  rows.forEach((r, i) => {
    const top = 336 + i * rowHeight, y = top + rowHeight / 2 + 10;
    if (i % 2) block(top, rowHeight, "#edf5f1");
    text(say(r.name), 68, y, 30, 318);
    text(inr(r.price) + say(PER_SHORT[r.unit]), 412, y, 31, 249, green, 800);
    text(inr(r.low) + " – " + inr(r.high), 680, y, 26, 265, ink, 400);
    text(say(r.basis === "average" ? ["Average", "సగటు", "ಸರಾಸರಿ"] : r.basis === "midpoint" ? ["Midpoint", "మధ్య విలువ", "ಮಧ್ಯಬಿಂದು"]
      : r.basis === "modal" ? ["Modal", "మోడల్", "ಮೋಡಲ್"] : ["Reported", "నమోదు", "ದಾಖಲೆ"]), 964, y, 25, 208);
  });
  const source = [...new Set(rows.map((x) => x.source === "Agmarknet" ? "Agmarknet" : say(["Market editors", "సంపాదకులు", "ಸಂಪಾದಕರು"])))].join(" + ");
  block(1478, 276, "#eef5f1");
  text(say(["Source", "మూలం", "ಮೂಲ"]) + " · " + source, 68, 1546, 30, 1100);
  text(say(["1 quintal = 100 kg. Confirm rates before trading.", "1 క్వింటాలు = 100 కిలోలు. అమ్మే ముందు ధర తెలుసుకోండి.", "1 ಕ್ವಿಂಟಲ್ = 100 ಕೆಜಿ. ಮಾರಾಟಕ್ಕೂ ಮುನ್ನ ಬೆಲೆ ಪರಿಶೀಲಿಸಿ."]), 68, 1604, 26, 1100, ink, 400);
  text(say(["Latest prices", "తాజా ధరలు", "ಇತ್ತೀಚಿನ ಬೆಲೆಗಳು"]), 68, 1663, 26, 1100, green);
  text(url, 68, 1706, 24, 1100, green, 400);

  const pdf = await PDFDocument.create();
  pdf.setTitle(`Mana Ooru · ${say(d.market.name)} · ${date}`);
  const page = pdf.addPage([595, 842]);
  const image = await pdf.embedJpg(canvas.toDataURL("image/jpeg", 0.94));
  page.drawImage(image, { x: 0, y: 0, width: 595, height: 842 });
  const link = pdf.context.obj({ Type: "Annot", Subtype: "Link", Rect: [28, 12, 565, 60], Border: [0, 0, 0],
    A: { Type: "Action", S: "URI", URI: PDFString.of(url) } });
  page.node.set(PDFName.of("Annots"), pdf.context.obj([pdf.context.register(link)]));
  const a = document.createElement("a");
  a.download = `mana-ooru-${d.market.market.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${date}.pdf`;
  a.href = URL.createObjectURL(new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" }));
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
}
