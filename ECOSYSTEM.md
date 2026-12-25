# Ecosystem Map

Tools and libraries that work with the Open Pattern Format, by what they do with a document. Planned tools are in the [roadmap](ROADMAP.md#tools). To look at a pattern without installing anything, open an OPF or DXF file in the [playground](https://open-patterns.org/playground/).

| Tool | Category | What it does | Runs as | OPF versions | Status |
| ---- | -------- | ------------ | ------- | ------------ | ------ |
| [opf-cli](#opf-cli) | Command line | Verifies, summarizes, converts and draws documents with one command, for people, scripts and coding agents | Command line | 0.5.0, 0.4.0 | Released on npm |
| [@open-patterns/opf](#open-patternsopf) | Types, validation | TypeScript types, JSON Schemas, the taxonomy and a validator | Library (JavaScript, TypeScript) | 0.5.0, 0.4.0 | Released on npm |
| [dxf2opf](#dxf2opf) | Conversion | Converts ASTM/AAMA DXF patterns to OPF documents | Command line, library (JavaScript, TypeScript) | 0.5.0 | Released on npm |
| [opf2dxf](#opf2dxf) | Conversion | Converts documents to ASTM/AAMA DXF patterns for pattern CAD systems | Command line, library (JavaScript, TypeScript) | 0.5.0, 0.4.0 | Released on npm |
| [opf2svg](#opf2svg) | Rendering | Converts documents to SVG drawings at true scale | Command line, library (JavaScript, TypeScript) | 0.5.0, 0.4.0 | Released on npm |
| [opf-react](#opf-react) | Viewing | Shows documents in web apps, and has the parts to build viewers with your own layers and tools | Library (React) | 0.5.0, 0.4.0 | Released on npm |

## Command line

### opf-cli

One command, `opf`, for the validator and the converters below. It reads files and streams, so the steps combine. It also summarizes a document without its geometry, draws PNG, JPEG and WebP images, and prints the JSON Schema and the taxonomy offline.

```bash
npm install -g @open-patterns/opf-cli

opf verify pattern.opf.json
opf info pattern.opf.json
opf image pattern.opf.json -o pattern.png
opf dxf2opf pattern.dxf | opf opf2svg - -o pattern.svg
```

For scripts and coding agents, `--json` writes results and messages as JSON with stable codes. The documentation has [instructions for agents](https://github.com/open-patterns-org/opf-cli#use-by-programs-and-agents) to copy into a project.

- **Links:** [npm](https://www.npmjs.com/package/@open-patterns/opf-cli), [source and documentation](https://github.com/open-patterns-org/opf-cli)
- **License:** Apache 2.0

## Types and validation

### @open-patterns/opf

The format for JavaScript and TypeScript. It has types for every supported version, the JSON Schemas and the taxonomy as data, and a validator that checks a document against its schema, the semantic rules of [SPEC.md §11.2](SPEC.md#11-conformance) and the taxonomy version it declares.

```bash
npm install @open-patterns/opf
```

```ts
import type { OpfDocument } from '@open-patterns/opf';
import { validate } from '@open-patterns/opf/validate';

const { valid, errors, warnings } = validate(JSON.parse(text));
```

- **Links:** [npm](https://www.npmjs.com/package/@open-patterns/opf), [source and documentation](https://github.com/open-patterns-org/open-pattern-format/tree/main/packages/opf)
- **License:** Apache 2.0; the included taxonomy is CC BY 4.0

## Conversion

### dxf2opf

Reads the ASTM D6673 / AAMA-292 DXF files that pattern CAD systems such as Gerber AccuMark and CLO export. It groups the blocks into pieces with one snapshot per size, joins each boundary into one closed outline and lifts the metadata into fields. It reports whatever it had to assume, repair or leave out. The library uses nothing from Node.

```bash
npx @open-patterns/dxf2opf pattern.dxf -o pattern.opf.json
```

```ts
import { convertDxf } from '@open-patterns/dxf2opf';

const { document, diagnostics } = convertDxf(bytes);
```

DXF contains no seams and no classification, so the documents have none.

- **Links:** [npm](https://www.npmjs.com/package/@open-patterns/dxf2opf), [source and documentation](https://github.com/open-patterns-org/dxf2opf)
- **License:** Apache 2.0

### opf2dxf

Writes ASTM D6673 / AAMA-292 DXF files, which pattern CAD systems import. A profile sets the style of the file for the system that will read it: CLO or Gerber AccuMark. The CLO profile was verified by importing into CLO 2025.2; the AccuMark profile has not been tested in AccuMark yet. It reports what was lost or changed. The library uses nothing from Node.

```bash
npx @open-patterns/opf2dxf pattern.opf.json -o pattern.dxf
```

```ts
import { convertOpf } from '@open-patterns/opf2dxf';

const { dxf, diagnostics } = convertOpf(document);
```

DXF has no place for seams, topstitching, garments and classification, so they are left out. Curves become polylines within a tolerance.

- **Links:** [npm](https://www.npmjs.com/package/@open-patterns/opf2dxf), [source and documentation](https://github.com/open-patterns-org/opf2dxf)
- **License:** Apache 2.0

## Rendering

### opf2svg

Draws a document as SVG: every piece in every size, seams, topstitches, notches, grain lines and piece labels. Each kind of line is a layer that can be left out, and pieces carry their id and classification as data attributes for styling and scripting. The library uses nothing from Node, so it also runs in the browser.

```bash
npx @open-patterns/opf2svg pattern.opf.json -o pattern.svg
```

```ts
import { generateSVG } from '@open-patterns/opf2svg';

const svg = generateSVG(JSON.parse(text), { sizes: ['M'] });
```

opf2svg skips references that do not resolve, so validate a document first to find errors in it.

- **Links:** [npm](https://www.npmjs.com/package/@open-patterns/opf2svg), [source and documentation](https://github.com/open-patterns-org/opf2svg)
- **License:** Apache 2.0

## Viewing

### opf-react

A viewer for React apps. It shows every piece and size with seams, topstitches, notches and all points and lines, and people can pan, zoom, measure and select. Use it as it is, or combine its parts with your own layers, controls and tools. The [playbook](https://open-patterns-org.github.io/opf-react/) has live examples with their code, and opens your own OPF and DXF files in the browser.

```bash
npm install @open-patterns/opf-react react
```

```tsx
import { PatternViewer } from '@open-patterns/opf-react';

<div style={{ height: 600 }}>
  <PatternViewer data={document} />
</div>;
```

The viewer does not check the document, so validate files from elsewhere first.

- **Links:** [playbook](https://open-patterns-org.github.io/opf-react/), [npm](https://www.npmjs.com/package/@open-patterns/opf-react), [source and documentation](https://github.com/open-patterns-org/opf-react)
- **License:** Apache 2.0

## Add a tool

If you have built something that reads, writes or checks OPF documents, [open an issue](https://github.com/open-patterns-org/open-pattern-format/issues) or propose a change to this page. Include what the tool does, the OPF versions it supports, its license and a link.
