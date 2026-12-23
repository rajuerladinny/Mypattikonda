import { rowsOf } from "./areaData";

// Schools, colleges and preschools: see data/places/kodigehalli.json (list "education").
export const localEducation = rowsOf("education");

// By name, not from the list: outside Bengaluru the Kodigehalli list is never loaded.
const EDUCATION = new Set(["schools", "colleges", "tuition-preschools"]);
export const isEducation = (category: string) => EDUCATION.has(category);
