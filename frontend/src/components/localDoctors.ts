/* Which Doctors-page tab (specialty) each Kodigehalli clinic or hospital belongs to. Taken from what the name says, or,
   for a few well-known chains (Cloud Nine, Dr Batra's, Healing Hands, Sri Sathya Sai Institute), what they are known
   for. No doctor names, departments or timings are claimed; residents are told to call first. */

type Row = { name: string; type: string; category: string };

const BY_NAME: Record<string, string[]> = {
  "Happy Children’s Clinic": ["paediatrics"],
  "Kids Health Link": ["paediatrics"],
  "Sri Sai Child Clinic": ["paediatrics"],
  "Tirumala Newborn Kids and Ortho Clinic": ["paediatrics", "orthopaedics"],
  "Aster Women and Children Hospital": ["gynaecology", "paediatrics"],
  "Cloud Nine Hospital": ["gynaecology", "paediatrics"],
  "Kinder Women's Hospital & Fertility Center": ["gynaecology"],
  "Dr. Rao's Skin Clinic": ["skin"],
  "Bharat Piles & Fistula Clinic": ["surgery"],
  "Healing Hands Clinic - Whitefield": ["surgery"],
  "Shree Srinivasa Homeo Clinic": ["ayush"],
  "Dr. Batra Clinic": ["ayush"],
  "Sri Sathya Sai Institute of Higher Medical Sciences": ["cardiology"],
};

/** Large multi-speciality hospitals: shown on every specialty tab, with a "call to check the department" note. */
export const MULTI_SPECIALITY = new Set(["Manipal Hospital Whitefield", "Aster Hospital Whitefield Bangalore", "Vydehi Hospital"]);

/** General doctors: plain clinics, nursing homes and government hospitals with no specialty in their name. */
const GENERAL_HOSPITALS = new Set(["Seegehalli Government Hospital", "Shankar Nursing Home and Diagnostic Laboratory", "Maithri Nursing Home", "Amrik Hospital"]);

export function specialtiesOf(s: Row): string[] {
  if (s.category !== "hospitals") return [];
  if (s.type === "dental") return ["dental"];
  if (s.type === "physio") return ["orthopaedics"];
  if (s.type === "lab") return [];
  const named = BY_NAME[s.name];
  if (named) return named;
  if (s.type === "clinic" || GENERAL_HOSPITALS.has(s.name)) return ["general"];
  return [];
}

/** Rows for a tab: its own clinics, plus the multi-speciality hospitals (not for Ayurveda / Homeopathy). "" (All) keeps everything. */
export const forSpecialty = (sp: string) => (s: Row) => !sp || specialtiesOf(s).includes(sp) || (sp !== "ayush" && MULTI_SPECIALITY.has(s.name));

/** True when a tab has no clinic of its own in the list, only the multi-speciality hospitals. */
export const onlyMulti = (sp: string, rows: readonly Row[]) => !!sp && !rows.some((s) => specialtiesOf(s).includes(sp));
