/* Shares the browser tests between machines: node e2e/split.mjs <list> <part> <parts>
   <list> is the output of `playwright test --list`. Prints this part's tests for `--test-list`.
   Playwright's own --shard cuts the list into equal lengths, which put most of the slow Kodigehalli tests on two machines.
   Here each test goes, slowest first, to the machine with the least so far. Every test lands on exactly one machine;
   a new test needs no change here. Weights are rough seconds and only affect the balance. */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const SLOW = [[/map filters every category/, 37], [/service coverage stays separate/, 26], [/ bengaluru\.spec/, 2.3], [/ pages\.spec/, 1.1]];
const weight = (line) => SLOW.find(([name]) => name.test(line))?.[1] ?? 0.8;

export function shares(text, parts) {
  const tests = text.split("\n").filter((l) => /^\s*\[\w+\] › /.test(l)).map((l) => l.trim());
  const said = Number(/^Total: (\d+) tests?/m.exec(text)?.[1]);
  if (!tests.length || tests.length !== said) throw new Error(`Read ${tests.length} tests, but Playwright listed ${said}.`);
  const out = Array.from({ length: parts }, () => ({ load: 0, at: [] }));
  for (const i of tests.map((_, i) => i).sort((a, b) => weight(tests[b]) - weight(tests[a]) || a - b)) {
    const least = out.reduce((x, y) => (y.load < x.load ? y : x));
    least.load += weight(tests[i]);
    least.at.push(i);
  }
  return out.map((s) => s.at.sort((a, b) => a - b).map((i) => tests[i])); // each machine keeps the usual order
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , file, part, parts] = process.argv;
  if (!(Number(part) >= 1 && Number(part) <= Number(parts))) throw new Error("The part must be between 1 and the number of machines.");
  console.log(shares(readFileSync(file, "utf8"), Number(parts))[part - 1].join("\n"));
}
