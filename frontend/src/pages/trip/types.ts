import type { ReactNode } from "react";

export type Text = [string,string,string]; // English, Telugu, Kannada
export type Stop = {
  point: [number,number];
  name: Text;
  period: number; // 0 morning, 1 afternoon, 2 evening, 3 night
  stay: number; // our suggestion in minutes; the family can change it
  icon: string;
  hours?: [number,number][]; // minutes after midnight, only from an official page
  weekend?: [number,number][]; // Saturday and Sunday, where they differ
  sunday?: [number,number][]; // Sunday only, where it alone differs
  hoursFrom?: string;
  ticket?: {adult:number; child:number; onwards?:boolean}; // rupees, from the official page in source
  note?: Text; // from an official page about the place
  query?: string;
  optional?: boolean;
  source?: string;
  closedOn?: number; // weekday it is shut: 0 Sunday … 6 Saturday
};
export type Day = { title: Text; short: Text; tip: Text; stops: Stop[] };
export type Photo = { src:string; file:string; by:string; licence:string; url:string };

/* One city's trip. The planner itself (TripPlanner.tsx) is shared; everything about the city is here. */
export type Trip = {
  slug: string; // /journey/<slug>
  name: Text;
  title: Text; // first line of a public post
  region: string; // added to a place's English name in map searches
  centre: [number,number]; // where trips out and back are counted from, as hotels differ
  art: ReactNode;
  days: Day[]; // three or four
  covers: (Photo & {stop:string})[]; // one a day, from Wikimedia Commons
  photos: Record<string,Photo>; // by the stop's English name
  sources: Text; // where hours and prices come from, and when they were read
  ticketNote: Text;
  farDay: number; // the day with the most driving, where the cab kilometre check shows
  store: string; // key for the visited list kept on the phone
};
