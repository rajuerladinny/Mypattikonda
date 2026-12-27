/* The photo contest on real networks: what went wrong in the reader's language, and trying again by itself when the
   signal drops or many people send at once. */
import { ApiError, request } from "../api";

type Say = (en: string, te: string, kn: string) => string;

/** The server makes its largest copy 1600 wide, so a bigger upload only costs the sender data and time. */
export const CONTEST_PHOTO = { maxSide: 2200, target: 600_000 };
export const RETRY_AFTER = [4, 8, 15, 25, 40]; // seconds

/** No answer at all (fetch gives a TypeError when the signal is gone), or the server is busy: worth another try. A
 *  refusal is not, nor is "Not now" to the posting rules. */
export const mayPass = (e: unknown) => e instanceof TypeError || e instanceof ApiError && [502, 503, 504, 520, 522, 524].includes(e.status);

const wait = (s: number) => new Promise<void>((done) => {
  const finish = () => { clearTimeout(t); window.removeEventListener("online", finish); done(); };
  const t = setTimeout(finish, s * 1000);
  window.addEventListener("online", finish); // the signal is back: no need to wait longer
});

/** Sends the form, and again after a pause when there was no answer. `send_id` lets the server keep it once. */
export async function sendPhoto(form: FormData, again: (n: number) => void): Promise<void> {
  if (!form.get("send_id")) form.set("send_id", crypto.randomUUID());
  for (let n = 0; ; n++) {
    try {
      await request("/contest/entries", { form });
      return;
    } catch (e) {
      if (n >= RETRY_AFTER.length || !mayPass(e)) throw e;
      again(n + 1);
      await wait(RETRY_AFTER[n]);
    }
  }
}

export function contestProblem(say: Say, e: unknown, what: "photo" | "vote"): string {
  if (!(e instanceof ApiError || e instanceof TypeError)) return (e as Error).message; // "Not now" to the posting rules, in the reader's language
  const status = e instanceof ApiError ? e.status : 0;
  if (mayPass(e)) {
    return status
      ? say("Many people are using the site right now. Please try again in a minute.", "ఇప్పుడు చాలా మంది సైట్ వాడుతున్నారు. ఒక నిమిషం తర్వాత మళ్లీ ప్రయత్నించండి.", "ಈಗ ತುಂಬಾ ಜನ ಸೈಟ್ ಬಳಸುತ್ತಿದ್ದಾರೆ. ಒಂದು ನಿಮಿಷದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.")
      : what === "photo"
        ? say("No signal, so your photo was not sent. It is still here: tap Send again when the signal is better.", "సిగ్నల్ లేదు, మీ ఫోటో వెళ్లలేదు. ఫోటో ఇక్కడే ఉంది: సిగ్నల్ వచ్చాక మళ్లీ పంపండి నొక్కండి.", "ಸಿಗ್ನಲ್ ಇಲ್ಲ, ನಿಮ್ಮ ಫೋಟೋ ಹೋಗಿಲ್ಲ. ಫೋಟೋ ಇಲ್ಲೇ ಇದೆ: ಸಿಗ್ನಲ್ ಬಂದ ಮೇಲೆ ಮತ್ತೆ ಕಳುಹಿಸಿ ಒತ್ತಿ.")
        : say("No signal, so your vote was not counted. Please tap again.", "సిగ్నల్ లేదు, మీ ఓటు నమోదు కాలేదు. మళ్లీ నొక్కండి.", "ಸಿಗ್ನಲ್ ಇಲ್ಲ, ನಿಮ್ಮ ಮತ ದಾಖಲಾಗಿಲ್ಲ. ಮತ್ತೆ ಒತ್ತಿ.");
  }
  if (status === 429 && what === "photo" && (e as Error).message.startsWith("You have sent")) {
    return say("You have already sent two photos this week from this phone.", "ఈ ఫోన్ నుంచి ఈ వారం ఇప్పటికే రెండు ఫోటోలు పంపారు.", "ಈ ಫೋನ್‌ನಿಂದ ಈ ವಾರ ಈಗಾಗಲೇ ಎರಡು ಫೋಟೋ ಕಳುಹಿಸಿದ್ದೀರಿ.");
  }
  if (status === 429) {
    return say("Very many came from this connection. Please try from another network, or tomorrow.", "ఈ కనెక్షన్ నుంచి చాలా ఎక్కువగా వచ్చాయి. వేరే నెట్‌వర్క్ నుంచి లేదా రేపు ప్రయత్నించండి.", "ಈ ಸಂಪರ್ಕದಿಂದ ತುಂಬಾ ಹೆಚ್ಚು ಬಂದಿವೆ. ಬೇರೆ ನೆಟ್‌ವರ್ಕ್‌ನಿಂದ ಅಥವಾ ನಾಳೆ ಪ್ರಯತ್ನಿಸಿ.");
  }
  if (status === 404) {
    return what === "photo" ? say("The contest has closed, so new photos can't be sent.", "పోటీ ముగిసింది, కొత్త ఫోటోలు పంపలేరు.", "ಸ್ಪರ್ಧೆ ಮುಗಿದಿದೆ, ಹೊಸ ಫೋಟೋ ಕಳುಹಿಸಲು ಆಗುವುದಿಲ್ಲ.")
      : say("This photo can't be voted for any more. Please open the page again.", "ఈ ఫోటోకు ఇక ఓటు వేయలేరు. పేజీని మళ్లీ తెరవండి.", "ಈ ಫೋಟೋಗೆ ಇನ್ನು ಮತ ಹಾಕಲು ಆಗುವುದಿಲ್ಲ. ಪುಟವನ್ನು ಮತ್ತೆ ತೆರೆಯಿರಿ.");
  }
  if (status === 413 || status === 422) {
    return say("This file can't be used. Please choose a photo from your gallery (JPG or PNG, up to 15 MB).", "ఈ ఫైల్ పనికిరాదు. మీ గ్యాలరీ నుంచి ఒక ఫోటో ఎంచుకోండి (JPG లేదా PNG, 15 MB వరకు).", "ಈ ಫೈಲ್ ಬಳಸಲು ಆಗುವುದಿಲ್ಲ. ನಿಮ್ಮ ಗ್ಯಾಲರಿಯಿಂದ ಒಂದು ಫೋಟೋ ಆಯ್ಕೆ ಮಾಡಿ (JPG ಅಥವಾ PNG, 15 MB ವರೆಗೆ).");
  }
  return say("Something went wrong. Please try again.", "ఏదో పొరపాటు జరిగింది. మళ్లీ ప్రయత్నించండి.", "ಏನೋ ತಪ್ಪಾಗಿದೆ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.");
}
