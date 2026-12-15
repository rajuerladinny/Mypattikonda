import { rowsOf } from "./areaData";

// Schools, colleges and preschools: see data/places/kodigehalli.json (list "education").
export const localEducation = rowsOf("education");

export const isEducation=(category:string)=>localEducation.some(row=>row.category===category);
