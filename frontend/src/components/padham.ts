/* Padham's engine: a small Rust program compiled to WebAssembly (wasm/game). It cuts a Telugu or Kannada
   word into the letters people read (క్యా, రె, ట్), shuffles them the same way on every phone for the day,
   adds decoys, and checks a typed answer in either script ("tamata" for టమాటా). */

import wasmUrl from "../wasm/game.wasm?url";

export type Tile = { text: string; latin: string; at: number | null };
export type Puzzle = { length: number; latin: string; tiles: Tile[] };
export type Engine = {
  puzzle: (word: string, seed: string, others: string[], decoys: number) => Puzzle;
  check: (word: string, typed: string) => boolean;
};

type Exports = {
  memory: WebAssembly.Memory;
  alloc: (n: number) => number;
  dealloc: (p: number, n: number) => void;
  game_puzzle: (p: number, n: number, decoys: number) => bigint;
  game_check: (p: number, n: number) => number;
};

let loading: Promise<Engine> | null = null;

export function loadEngine(): Promise<Engine> {
  loading ??= (async () => {
    const { instance } = await WebAssembly.instantiate(await (await fetch(wasmUrl)).arrayBuffer(), {});
    const w = instance.exports as unknown as Exports;
    const enc = new TextEncoder();
    const dec = new TextDecoder();
    const withInput = <T,>(s: string, f: (p: number, n: number) => T): T => {
      const b = enc.encode(s);
      const p = w.alloc(b.length);
      new Uint8Array(w.memory.buffer, p, b.length).set(b);
      try { return f(p, b.length); } finally { w.dealloc(p, b.length); }
    };
    const clean = (s: string) => s.replace(/\u001f/g, " ");
    return {
      puzzle: (word, seed, others, decoys) => withInput([word, seed, ...others].map(clean).join("\u001f"), (p, n) => {
        const v = BigInt.asUintN(64, w.game_puzzle(p, n, decoys));
        const rp = Number(v >> 32n), rn = Number(v & 0xffffffffn);
        const out = dec.decode(new Uint8Array(w.memory.buffer, rp, rn));
        w.dealloc(rp, rn);
        return JSON.parse(out) as Puzzle;
      }),
      check: (word, typed) => withInput(`${clean(word)}\u001f${clean(typed)}`, (p, n) => w.game_check(p, n) === 1),
    };
  })();
  loading.catch(() => { loading = null; });
  return loading;
}
