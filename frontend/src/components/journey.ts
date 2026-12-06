/* The bus and train journey planner: a small Rust program compiled to WebAssembly (wasm/journey, built with
   scripts/build-wasm.sh). The page gets the network once (/api/journeys/network) and every question is then
   answered on the phone: instant, and still working with no signal. */

import { request } from "../api";
import wasmUrl from "../wasm/journey.wasm?url";

export type NetPlace = { id: string; name: string; local: string };
export type NetLeg = { from: string; to: string; depart: number; minutes: number; estimated: boolean; mode: "b" | "t"; days: number; label: string; ref: string };
export type NetworkData = { places: NetPlace[]; legs: NetLeg[]; home: string };
export type PlaceHit = { id: string; name: string; local: string; score: number };
export type Step = {
  from: string; from_local: string; to: string; to_local: string; depart: string; arrive: string;
  depart_day: number; arrive_day: number; minutes: number; mode: "bus" | "train"; estimated: boolean; label: string; ref: string;
};
export type Trip = { depart: string; arrive: string; arrive_day: number; minutes: number; changes: number; estimated: boolean; steps: Step[] };

type Exports = {
  memory: WebAssembly.Memory;
  alloc: (n: number) => number;
  dealloc: (p: number, n: number) => void;
  journey_load: (p: number, n: number) => number;
  journey_places: (p: number, n: number, limit: number) => bigint;
  journey_plan: (a: number, an: number, b: number, bn: number, after: number, weekday: number, count: number) => bigint;
};

export type Planner = {
  network: NetworkData;
  legs: number;
  places: (q: string, limit?: number) => PlaceHit[];
  plan: (from: string, to: string, afterMinutes: number, weekday: number, count?: number) => Trip[];
};

const R = "\u001e";
const F = "\u001f";
const clean = (s: string) => s.replace(/[\u001e\u001f]/g, " ");

/** The network in the planner's text format (records and fields split by control characters). */
export function encode(n: NetworkData): string {
  const ps = n.places.map((p) => ["P", p.id, p.name, p.local].map(clean).join(F));
  const ls = n.legs.map((l) => ["L", l.from, l.to, l.depart, l.minutes, l.estimated ? 1 : 0, l.mode, l.days, l.label, l.ref].map((x) => clean(String(x))).join(F));
  return [...ps, ...ls].join(R);
}

let loading: Promise<Planner> | null = null;

export function loadJourneyPlanner(): Promise<Planner> {
  loading ??= (async () => {
    const [bytes, network] = await Promise.all([fetch(wasmUrl).then((r) => r.arrayBuffer()), request<NetworkData>("/journeys/network")]);
    const { instance } = await WebAssembly.instantiate(bytes, {});
    const w = instance.exports as unknown as Exports;
    const enc = new TextEncoder();
    const dec = new TextDecoder();
    const put = (s: string): [number, number] => {
      const b = enc.encode(s);
      const p = w.alloc(b.length);
      new Uint8Array(w.memory.buffer, p, b.length).set(b);
      return [p, b.length];
    };
    const take = <T,>(r: bigint): T => {
      const v = BigInt.asUintN(64, r);
      const p = Number(v >> 32n);
      const n = Number(v & 0xffffffffn);
      const s = dec.decode(new Uint8Array(w.memory.buffer, p, n));
      w.dealloc(p, n);
      return JSON.parse(s) as T;
    };
    const legs = w.journey_load(...put(encode(network)));
    return {
      network,
      legs,
      places: (q, limit = 6) => take<PlaceHit[]>(w.journey_places(...put(q), limit)),
      plan: (from, to, after, weekday, count = 3) => {
        const [a, an] = put(from);
        const [b, bn] = put(to);
        return take<Trip[]>(w.journey_plan(a, an, b, bn, after, weekday, count));
      },
    };
  })();
  loading.catch(() => { loading = null; });
  return loading;
}
