import { test, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { journey } from "../src/components/metroJourney";
import data from "../src/components/metroFares.json" with { type: "json" };

test("every fare pair has a continuous journey with the correct terminal in each direction", () => {
  const counts = [0, 0, 0, 0];
  const lines: Record<string, string[]> = data.lines;
  for (const { id: from } of data.stations) {
    for (const { id: to } of data.stations) {
      if (from === to) continue;
      const legs = journey(lines, from, to);
      counts[legs.length - 1]++;
      let at = from;
      const visited = new Set([from]);
      for (const { line, stops, towards } of legs) {
        const ids = lines[line];
        assert.equal(stops[0], at);
        const step = ids.at(-1) === towards ? 1 : -1;
        assert.equal(towards, ids.at(step === 1 ? -1 : 0));
        for (const next of stops.slice(1)) {
          assert.equal(ids.indexOf(next) - ids.indexOf(at), step);
          assert(!visited.has(next));
          visited.add(next);
          at = next;
        }
      }
      assert.equal(at, to);
    }
  }
  expect(counts).toEqual([2594, 3312, 1390, 360]);
});
