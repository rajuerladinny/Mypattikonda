export type Leg = { line: string; towards: string; stops: string[] };

// Search one train ride at a time. Each shared station in the reviewed
// network permits transfers both ways, including when starting there.
export function journey(lines: Record<string, string[]>, from: string, to: string): Leg[] {
  const queue: { at: string; legs: Leg[] }[] = [{ at: from, legs: [] }];
  const seen = new Set([from]);
  for (const { at, legs } of queue) {
    if (at === to) return legs;
    for (const [line, ids] of Object.entries(lines)) {
      const start = ids.indexOf(at);
      if (start < 0) continue;
      for (const step of [-1, 1]) {
        const towards = step === 1 ? ids[ids.length - 1] : ids[0];
        const stops = [at];
        for (let i = start + step; i >= 0 && i < ids.length; i += step) {
          const next = ids[i];
          stops.push(next);
          if (seen.has(next)) continue;
          seen.add(next);
          queue.push({ at: next, legs: [...legs, { line, towards, stops: [...stops] }] });
        }
      }
    }
  }
  return [];
}
