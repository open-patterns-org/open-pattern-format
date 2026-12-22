# @open-patterns/opf

The [Open Pattern Format (OPF)](https://open-patterns.org/) for JavaScript and TypeScript: types, JSON Schemas, the OPF Garment Taxonomy and a validator, all generated from the [specification repository](https://github.com/open-patterns-org/open-pattern-format).

```bash
npm install @open-patterns/opf
```

## Types

```ts
import type { OpfDocument, Piece, Seam } from '@open-patterns/opf';
import type { Opf04 } from '@open-patterns/opf';

const doc: OpfDocument = JSON.parse(text); // the current version, OPF 0.5.0
const old: Opf04.OpfDocument = …;          // every supported version, by namespace
```

The types are generated from the JSON Schema of each version. Importing them loads no code.

Classification fields are plain strings, because documents may use newer taxonomy versions and `x-` extensions. The ids of the current taxonomy are available as literal types (`PieceGroupId`, `PieceRoleIds['sleeve']`, `GarmentCategoryId`, …) for code that produces classifications.

## Validation

```ts
import { validate } from '@open-patterns/opf/validate';

const result = validate(JSON.parse(text));
// { valid: false, version: '0.5.0',
//   errors: ['sewing[0].first: piece reference "SLEEVE" resolves to 0 pieces (rule 6)'],
//   warnings: ['3 of 6 boundaries run clockwise; counter-clockwise is recommended (§5.4)'] }
```

`validate` checks the JSON Schema of the document's version, then the semantic rules of [SPEC.md §11.2](https://open-patterns.org/spec/#11-conformance), including classification values against the taxonomy the document declares. Warnings report departures from recommendations and checks that could not be made, such as an unknown taxonomy version; pass `{ taxonomies: [...] }` to check against other taxonomy versions.

## Schemas and taxonomy

```ts
import { schemas, OPF_VERSION } from '@open-patterns/opf/schema';
import { taxonomies, TAXONOMY_VERSION } from '@open-patterns/opf/taxonomy';

schemas['0.5.0'];       // the JSON Schema, also at https://open-patterns.org/schema/opf-0.5.0.json
taxonomies['0.1.0'];    // the taxonomy, also at https://open-patterns.org/taxonomy/opf-taxonomy-0.1.0.json
```

## Versions

The package's major and minor version follow the OPF version it describes: 0.5.x describes OPF 0.5.0 and reads 0.4.0 documents. The patch number belongs to the package.

## License

Schemas and code: [Apache 2.0](LICENSE). The OPF Garment Taxonomy: [CC BY 4.0](LICENSE-SPEC). Copyright PixaScale GmbH.
