#!/usr/bin/env node
// Fails when a source file has more literal colours (hex, rgb/hsl/oklch functions) than its entry in
// color-baseline.json. Colours belong in src/app/tokens.css; see DESIGN.md. Files not in the baseline
// may have none. Migrating a page lowers its count: run with --update to record the lower numbers.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const baselinePath = join(root, 'scripts/color-baseline.json');
const allowed = new Set(['src/app/tokens.css', 'src/app/audience.css']);
const literal =
  /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/gi;

function* sources(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* sources(path);
    else if (/\.(css|tsx?)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) yield path;
  }
}

const counts = {};
for (const path of sources(join(root, 'src'))) {
  const file = relative(root, path);
  if (allowed.has(file)) continue;
  const text = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const found = text.match(literal)?.length ?? 0;
  if (found) counts[file] = found;
}

const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'));
if (process.argv.includes('--update')) {
  const next = Object.fromEntries(
    Object.keys(counts)
      .filter((file) => file in baseline)
      .sort()
      .map((file) => [file, Math.min(counts[file], baseline[file])]),
  );
  writeFileSync(baselinePath, JSON.stringify(next, null, 2) + '\n');
}

const failures = Object.entries(counts).filter(([file, found]) => found > (baseline[file] ?? 0));
if (failures.length) {
  console.error('Literal colours found. Use the tokens in src/app/tokens.css (see DESIGN.md):');
  for (const [file, found] of failures) {
    console.error(`  ${file}: ${found} (allowed ${baseline[file] ?? 0})`);
  }
  process.exit(1);
}
const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
console.log(`Colour literals: ${total} in ${Object.keys(counts).length} legacy files, none new`);
