// The groups of hospitals; the same words as backend seo.CARE_TEXT, then the word for one of them.
export const CARE: Record<string, { icon: string; colour: string; all: [string, string, string]; one: [string, string, string] }> = {
  hospital: { icon: "hospital", colour: "#b3261e", all: ["Hospitals", "ಆಸ್ಪತ್ರೆಗಳು", "ఆసుపత్రులు"], one: ["Hospital", "ಆಸ್ಪತ್ರೆ", "ఆసుపత్రి"] },
  clinic: { icon: "clinic", colour: "#1f6f8b", all: ["Clinics and others", "ಕ್ಲಿನಿಕ್ ಮತ್ತು ಇತರೆ", "క్లినిక్‌లు, ఇతరాలు"], one: ["Clinic", "ಕ್ಲಿನಿಕ್", "క్లినిక్"] },
  dental: { icon: "dental", colour: "#6f44a8", all: ["Dentists", "ದಂತ ಚಿಕಿತ್ಸೆ", "దంత వైద్యం"], one: ["Dentist", "ದಂತ ಚಿಕಿತ್ಸೆ", "దంత వైద్యం"] },
  lab: { icon: "lab", colour: "#96600a", all: ["Labs and scans", "ಲ್ಯಾಬ್ ಮತ್ತು ಸ್ಕ್ಯಾನ್", "ల్యాబ్, స్కాన్"], one: ["Lab or scan", "ಲ್ಯಾಬ್, ಸ್ಕ್ಯಾನ್", "ల్యాబ్, స్కాన్"] },
  doctor: { icon: "clinic", colour: "#52665f", all: ["Doctors", "ವೈದ್ಯರು", "డాక్టర్లు"], one: ["Doctor", "ವೈದ್ಯರು", "డాక్టర్"] },
  animal: { icon: "pet", colour: "#7a5230", all: ["Animal hospitals", "ಪಶು ಆಸ್ಪತ್ರೆ", "పశువుల ఆసుపత్రులు"], one: ["Animal hospital", "ಪಶು ಆಸ್ಪತ್ರೆ", "పశువుల ఆసుపత్రి"] },
};
