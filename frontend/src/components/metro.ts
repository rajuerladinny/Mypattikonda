/* The Namma Metro planner: a small Rust program compiled to WebAssembly (wasm/metro in the repository,
   built with scripts/build-wasm.sh). It runs in the visitor's browser, so search and routes are instant and
   keep working on a weak signal once the page has loaded. Vite gives the file a content-hashed name, so it is
   cached for a year and works offline after the first visit. */

import wasmUrl from "../wasm/metro.wasm?url";

export type MetroLine = { id: string; name: string; colour: string; stations: string[] };
export type Network = { version: string; lines: MetroLine[]; minutes_per_stop: number; minutes_to_change: number };
export type Match = { name: string; lines: string[] };
export type Leg = { line: string; line_name: string; colour: string; from: string; to: string; towards: string; stops: number; stations: string[] };
export type Near = { name: string; km: number; lines: string[] };
export type PositionWarning = { kind: "no_position"; station: string } | { kind: "spacing"; line: string; a: string; b: string; km: number };
export type Journey = { found: true; from: string; to: string; stops: number; changes: number; minutes: number; legs: Leg[] } | { found: false };

type Exports = {
  memory: WebAssembly.Memory;
  alloc: (n: number) => number;
  dealloc: (p: number, n: number) => void;
  metro_stations: () => bigint;
  metro_search: (p: number, n: number, limit: number) => bigint;
  metro_plan: (a: number, an: number, b: number, bn: number) => bigint;
  metro_nearest: (lat: number, lon: number, n: number) => bigint;
  metro_warnings: () => bigint;
};

export type Planner = {
  network: Network;
  search: (q: string, limit?: number) => Match[];
  plan: (from: string, to: string) => Journey;
  /** Stations nearest a point (positions from Wikipedia; doubtful ones left out). */
  nearest: (lat: number, lon: number, n?: number) => Near[];
  warnings: () => PositionWarning[];
};

let loading: Promise<Planner> | null = null;

export function loadPlanner(): Promise<Planner> {
  loading ??= (async () => {
    const bytes = await (await fetch(wasmUrl)).arrayBuffer();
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
    const network = take<Network>(w.metro_stations());
    return {
      network,
      search: (q, limit = 6) => {
        const [p, n] = put(q);
        try { return take<Match[]>(w.metro_search(p, n, limit)); } finally { w.dealloc(p, n); }
      },
      plan: (from, to) => {
        const [a, an] = put(from);
        const [b, bn] = put(to);
        try { return take<Journey>(w.metro_plan(a, an, b, bn)); } finally { w.dealloc(a, an); w.dealloc(b, bn); }
      },
      nearest: (lat, lon, n = 3) => take<Near[]>(w.metro_nearest(lat, lon, n)),
      warnings: () => take<PositionWarning[]>(w.metro_warnings()),
    };
  })();
  loading.catch(() => { loading = null; });
  return loading;
}
