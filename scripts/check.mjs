// Validates OPF documents with the validator of the @open-patterns/opf package (packages/opf):
// the JSON Schema of their version (SPEC.md §10) and the semantic rules (§11.2), including
// classification values against the taxonomy (§9.4). Without arguments it also checks the
// repository's own consistency: SPEC.md Appendix A matches examples/minimal.opf.json, and
// TAXONOMY.md matches taxonomy/opf-taxonomy.json.
//
//   npm run check [-- file.opf.json ...]     (default: examples/*.opf.json)
//
// The package must be built first; `npm run check` does that.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { validate } from '../packages/opf/dist/validate.js';
import { BEGIN, END, renderTables } from './taxonomy-tables.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

let failed = false;
const report = (file, errors, warnings = []) => {
  if (errors.length) {
    failed = true;
    console.error(`✗ ${file}`);
    for (const e of errors) console.error(`    ${e}`);
  } else console.log(`✓ ${file}`);
  for (const w of warnings) console.log(`    ! ${w}`);
};

const args = process.argv.slice(2);
const files = args.length
  ? args
  : readdirSync(join(root, 'examples'))
      .filter((f) => f.endsWith('.opf.json'))
      .map((f) => join(root, 'examples', f));

for (const file of files) {
  const name = relative(root, file);
  const result = validate(JSON.parse(readFileSync(file, 'utf8')));
  report(result.valid ? `${name} (OPF ${result.version})` : name, result.errors, result.warnings);
}

if (!args.length) {
  // SPEC.md Appendix A must embed examples/minimal.opf.json.
  const spec = readFileSync(join(root, 'SPEC.md'), 'utf8');
  const appendix = spec.split('## Appendix A')[1]?.split('\n## ')[0] ?? '';
  const block = appendix.match(/```json\r?\n([\s\S]*?)\r?\n```/);
  const example = JSON.parse(readFileSync(join(root, 'examples/minimal.opf.json'), 'utf8'));
  const inSync = block && isDeepStrictEqual(JSON.parse(block[1]), example);
  report('SPEC.md Appendix A matches examples/minimal.opf.json', inSync ? [] : ['appendix differs from the example file']);

  // The version stated in SPEC.md must match the example documents.
  const stated = spec.match(/\*\*Version (\d+\.\d+\.\d+)\*\*/)?.[1];
  report(`SPEC.md version ${stated} matches examples`, stated === example.version ? [] : [`example has ${example.version}`]);

  // The current schema is the one SPEC.md specifies.
  const current = JSON.parse(readFileSync(join(root, 'schema/opf.schema.json'), 'utf8'));
  report('schema/opf.schema.json is the SPEC.md version', current.$id.endsWith(`opf-${stated}.json`) ? [] : [current.$id]);

  // TAXONOMY.md: version and generated tables match taxonomy/opf-taxonomy.json.
  const taxonomy = JSON.parse(readFileSync(join(root, 'taxonomy/opf-taxonomy.json'), 'utf8'));
  const tmd = readFileSync(join(root, 'TAXONOMY.md'), 'utf8');
  const generated = tmd.split(BEGIN)[1]?.split(END)[0]?.trim();
  const tErrors = [];
  if (generated !== renderTables(taxonomy).trim()) tErrors.push('tables out of date: run node scripts/taxonomy-tables.mjs');
  if (tmd.match(/\*\*Version (\d+\.\d+\.\d+)\*\*/)?.[1] !== taxonomy.version) tErrors.push('version differs');
  if (!taxonomy.$id.endsWith(`opf-taxonomy-${taxonomy.version}.json`)) tErrors.push(`$id ${taxonomy.$id} does not name the version`);
  if (example.taxonomy !== taxonomy.version) tErrors.push(`example uses taxonomy ${example.taxonomy}`);
  report(`TAXONOMY.md matches taxonomy/opf-taxonomy.json (${taxonomy.version})`, tErrors);
}

process.exit(failed ? 1 : 0);
