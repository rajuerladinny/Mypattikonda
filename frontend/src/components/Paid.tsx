import { useWords } from "./stockText";

/* Paid places on the site. The same word everywhere, and never the word or colour used for a checked listing. */

export function PaidLabel({ className = "" }: { className?: string }) {
  const { w } = useWords();
  return <span className={`paid-label ${className}`}>{w("Sponsored", "ప్రాయోజితం", "ಪ್ರಾಯೋಜಿತ")}</span>;
}

/** Above a list that has a paid place in it. */
export function PaidNote({ show }: { show: boolean }) {
  const { w } = useWords();
  if (!show) return null;
  return <p className="small muted" data-testid="paid-note">{w("Shops marked “Sponsored” paid to be shown first. It doesn't mean we checked them: look for “Checked by editors”.",
    "“ప్రాయోజితం” అని ఉన్న దుకాణాలు ముందుగా కనిపించడానికి డబ్బు చెల్లించాయి. అంటే మేము పరిశీలించామని కాదు: “ఎడిటర్లు పరిశీలించారు” గుర్తు చూడండి.",
    "“ಪ್ರಾಯೋಜಿತ” ಎಂದಿರುವ ಅಂಗಡಿಗಳು ಮೊದಲು ಕಾಣಿಸಲು ಹಣ ನೀಡಿವೆ. ಅಂದರೆ ನಾವು ಪರಿಶೀಲಿಸಿದ್ದೇವೆ ಎಂದಲ್ಲ: “ಸಂಪಾದಕರು ಪರಿಶೀಲಿಸಿದ್ದಾರೆ” ಗುರುತು ನೋಡಿ.")}</p>;
}
