// Generates the vocabulary tables of TAXONOMY.md from taxonomy/opf-taxonomy.json.
//
//   node scripts/taxonomy-tables.mjs          rewrites the generated part of TAXONOMY.md
//   (check.mjs imports renderTables() to verify that TAXONOMY.md is in sync)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const BEGIN = '<!-- BEGIN GENERATED: node scripts/taxonomy-tables.mjs -->';
export const END = '<!-- END GENERATED -->';

const cell = (s = '') => s.replace(/\|/g, '\\|');

function valueTable(values) {
  const rows = values.map((v) => `| \`${v.id}\` | ${cell(v.definition)} |`);
  return ['| Value | Definition |', '| ----- | ---------- |', ...rows].join('\n');
}

export function renderTables(t) {
  const out = [];
  out.push('### Piece groups and roles', '');
  out.push('| Group | Roles |', '| ----- | ----- |');
  for (const g of t.pieceGroups) out.push(`| \`${g.id}\` | ${g.roles.map((r) => `\`${r.id}\``).join(', ')} |`);
  for (const g of t.pieceGroups) {
    out.push('', `#### \`${g.id}\`: ${g.label}`, '', cell(g.definition), '');
    out.push('| Role | Label | Definition |', '| ---- | ----- | ---------- |');
    for (const r of g.roles) out.push(`| \`${r.id}\` | ${cell(r.label)} | ${cell(r.definition)} |`);
  }
  out.push('', '### Piece attributes');
  for (const [id, a] of Object.entries(t.pieceAttributes)) {
    out.push('', `#### \`${id}\``, '', cell(a.definition), '', valueTable(a.values));
  }
  out.push('', '### Garment category', '', cell(t.garmentCategory.definition), '', valueTable(t.garmentCategory.values));
  out.push('', '### Garment attributes');
  for (const [id, a] of Object.entries(t.garmentAttributes)) {
    out.push('', `#### \`${id}\``, '', cell(a.definition), '', valueTable(a.values));
  }
  return out.join('\n');
}

export function withTables(markdown, taxonomy) {
  const [head, rest] = markdown.split(BEGIN);
  const tail = rest?.split(END)[1];
  if (tail === undefined) throw new Error('TAXONOMY.md: generated-section markers not found');
  return `${head}${BEGIN}\n\n${renderTables(taxonomy)}\n\n${END}${tail}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = join(root, 'TAXONOMY.md');
  const taxonomy = JSON.parse(readFileSync(join(root, 'taxonomy/opf-taxonomy.json'), 'utf8'));
  writeFileSync(file, withTables(readFileSync(file, 'utf8'), taxonomy));
  console.log('TAXONOMY.md tables regenerated');
}
