import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { OpfDocument } from '../src/index.js';
import { validate } from '../src/validate.js';

const example = JSON.parse(readFileSync(new URL('../../../examples/minimal.opf.json', import.meta.url), 'utf8')) as OpfDocument;

/** The example with a change applied. */
function variant(change: (doc: any) => void): unknown {
  const doc = structuredClone(example);
  change(doc);
  return doc;
}

const errorsOf = (doc: unknown) => validate(doc).errors;

describe('validate', () => {
  it('accepts the specification example', () => {
    const result = validate(example);
    expect(result).toEqual({ valid: true, version: '0.5.0', errors: [], warnings: [] });
  });

  it('rejects a document without version', () => {
    expect(errorsOf({})).toEqual(['document has no "version" string']);
  });

  it('rejects unknown versions', () => {
    expect(errorsOf(variant((d) => (d.version = '9.0.0')))[0]).toMatch(/unknown OPF version "9.0.0"/);
  });

  it('checks the schema of the document version', () => {
    // A 0.4.0 document cannot use 0.5.0 fields.
    const errors = errorsOf(variant((d) => (d.version = '0.4.0')));
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.every((e) => e.startsWith('schema 0.4.0:'))).toBe(true);
  });

  it('accepts a 0.4.0 document', () => {
    const doc = variant((d) => {
      d.version = '0.4.0';
      delete d.taxonomy;
      delete d.garments;
      for (const p of d.pieces) {
        delete p.garment;
        delete p.classification;
      }
    });
    expect(validate(doc).valid).toBe(true);
  });

  it('reports schema errors with their path', () => {
    const errors = errorsOf(variant((d) => delete d.pieces[0].classification.source));
    expect(errors).toContain("schema 0.5.0: /pieces/0/classification must have required property 'source'");
  });

  it('names the unexpected property and the allowed values in schema errors', () => {
    const cases: Array<[(d: any) => void, string]> = [
      [(d) => (d.colour = 1), '/ must NOT have additional properties: "colour"'],
      [(d) => (d.pieces[0].foo = 1), '/pieces/0 must NOT have additional properties: "foo"'],
      [(d) => (d.asset.unit = 'cm'), '/asset/unit must be equal to one of the allowed values: "mm", "inch"'],
      [
        (d) => (d.pieces[0].sizes.S.boundary.segments[0].type = 'arc'),
        '/pieces/0/sizes/S/boundary/segments/0/type must be equal to constant: "lines"',
      ],
      [(d) => (d.pieces[0].classification.attributes[''] = 'x'), '/pieces/0/classification/attributes property name must be valid: ""'],
    ];
    for (const [change, error] of cases) expect(errorsOf(variant(change))).toContain(`schema 0.5.0: ${error}`);
  });

  it('accepts seam provenance and rejects unknown sources (§7.6)', () => {
    expect(validate(variant((d) => Object.assign(d.sewing[0], { source: 'inferred', confidence: 0.7 }))).valid).toBe(true);
    expect(errorsOf(variant((d) => (d.sewing[0].source = 'guessed')))[0]).toMatch(/sewing\/0\/source/);
  });
});

describe('semantic rules (§11.2)', () => {
  const cases: Array<[string, (d: any) => void, RegExp]> = [
    ['rule 1: odd vertex count', (d) => d.pieces[0].sizes.S.vertices.push(1), /odd number of vertex coordinates \(rule 1\)/],
    ['rule 2: vertex index out of range', (d) => (d.pieces[0].sizes.S.notches[0].vertex = 99), /vertex index 99 out of range \(pool has \d+\) \(rule 2\)/],
    ['rule 3: open boundary', (d) => (d.pieces[0].sizes.S.boundary.closed = false), /boundary is not closed \(rule 3\)/],
    ['rule 4: size not in the size run', (d) => (d.pieces[0].sizes.XL = d.pieces[0].sizes.S), /size XL: size not in document sizes \(rule 4\)/],
    ['rule 5: duplicate piece id', (d) => (d.pieces[1].id = d.pieces[0].id), /duplicate id "front" \(rule 5\)/],
    ['rule 5: duplicate topstitch style', (d) => d.topstitchStyles.push({ ...d.topstitchStyles[0] }), /topstitchStyles\[1\]: duplicate id .* \(rule 5\)/],
    ['rule 5: duplicate garment id', (d) => d.garments.push({ id: 'top' }), /garments\[1\]: duplicate id "top" \(rule 5\)/],
    ['rule 6: unresolved piece reference', (d) => (d.sewing[0].first.piece = 'nope'), /piece reference "nope" resolves to 0 pieces \(rule 6\)/],
    ['rule 7: missing contour', (d) => (d.sewing[0].first.contour = { property: 'internalLines', index: 5 }), /missing in size S \(rule 7\)/],
    ['rule 9: unknown topstitch style', (d) => (d.topstitching[0].style = 'nope'), /unknown style "nope" \(rule 9\)/],
    ['rule 10: unknown garment', (d) => (d.pieces[0].garment = 'nope'), /garment "nope" is not in garments \(rule 10\)/],
    ['rule 10: garment required with several garments', (d) => {
        d.garments.push({ id: 'second' });
        delete d.pieces[0].garment;
      }, /needs a garment, the document has 2 garments \(rule 10\)/],
    ['rule 11: classification without taxonomy', (d) => delete d.taxonomy, /classifications but no taxonomy \(rule 11\)/],
    ['rule 12: unknown group', (d) => (d.pieces[0].classification.group = 'wing'), /group "wing" is not in taxonomy 0.1.0 \(rule 12\)/],
    ['rule 12: role of another group', (d) => (d.pieces[0].classification.role = 'cuff'), /role "cuff" of group "body" .* \(rule 12\)/],
    ['rule 12: unknown attribute value', (d) => (d.pieces[0].classification.attributes.side = 'middle'), /value "middle" of piece attribute "side" .* \(rule 12\)/],
    ['rule 12: unknown attribute', (d) => (d.pieces[0].classification.attributes.colour = 'red'), /piece attribute "colour" .* \(rule 12\)/],
    ['rule 12: unknown category', (d) => (d.garments[0].classification.category = 'spacesuit'), /category "spacesuit" .* \(rule 12\)/],
  ];
  for (const [name, change, message] of cases) {
    it(name, () => {
      const errors = errorsOf(variant(change));
      expect(errors.some((e) => message.test(e)), errors.join('\n')).toBe(true);
    });
  }

  it('rule 8: start/end order on an open contour', () => {
    const doc = variant((d) => {
      for (const size of Object.keys(d.pieces[0].sizes)) {
        d.pieces[0].sizes[size].internalLines = [{ start: 0, closed: false, segments: [{ type: 'lines', to: [1] }] }];
      }
      d.sewing[0].first = { ...d.sewing[0].first, contour: { property: 'internalLines', index: 0 }, start: 0.8, end: 0.2 };
    });
    expect(errorsOf(doc).some((e) => /start\/end order invalid on an open contour \(rule 8\)/.test(e))).toBe(true);
  });

  it('accepts x- extensions everywhere in classifications (§9.6)', () => {
    const doc = variant((d) => {
      d.pieces[0].classification = { group: 'x-acme', role: 'x-widget', attributes: { 'x-k': 'v', side: 'x-mid' }, source: 'authored' };
      d.garments[0].classification.category = 'x-costume';
    });
    expect(validate(doc).valid).toBe(true);
  });

  it('warns, but does not fail, on an unknown taxonomy version', () => {
    const result = validate(variant((d) => (d.taxonomy = '0.9.0')));
    expect(result.valid).toBe(true);
    expect(result.warnings[0]).toMatch(/taxonomy 0.9.0 is unknown/);
  });

  it('checks against a taxonomy passed in', () => {
    const doc = variant((d) => {
      d.taxonomy = '0.9.0';
      d.pieces[0].classification.group = 'wing';
    });
    const taxonomy = { $id: 'x', title: 'x', version: '0.9.0', pieceGroups: [{ id: 'wing', roles: [] }], pieceAttributes: {}, garmentCategory: { definition: '', values: [] }, garmentAttributes: {} };
    const errors = validate(doc, { taxonomies: [taxonomy] }).errors;
    expect(errors.some((e) => /role "panel"/.test(e))).toBe(true);
    expect(errors.some((e) => /: group "wing"/.test(e))).toBe(false);
  });

  it('warns about clockwise boundaries (§5.4)', () => {
    const doc = variant((d) => {
      const snap = d.pieces[0].sizes.S;
      const to = snap.boundary.segments[0].to;
      snap.boundary.segments[0].to = [...to].reverse().slice(1).concat(snap.boundary.start);
      snap.boundary.start = to[to.length - 1];
    });
    const result = validate(doc);
    expect(result.warnings.some((w) => /run clockwise/.test(w))).toBe(true);
  });
});
