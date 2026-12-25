# Open Pattern Format (OPF)

OPF is an open, JSON-based format for 2D apparel patterns: the pieces of a garment, every size they are graded into, how they are sewn together and what each piece is. It is an open replacement for DXF with the ASTM D6673 / AAMA-292 conventions, and a foundation for software agents that work on patterns.

- **Specification:** [`SPEC.md`](SPEC.md) (version 0.5.0)
- **Taxonomy:** [`TAXONOMY.md`](TAXONOMY.md) (version 0.1.0), the shared vocabulary for piece and garment classification
- **Ecosystem map:** [`ECOSYSTEM.md`](ECOSYSTEM.md), the tools that work with OPF
- **Roadmap:** [`ROADMAP.md`](ROADMAP.md)
- **JSON Schema:** [`schema/opf.schema.json`](schema/opf.schema.json) (JSON Schema 2020-12)
- **Example:** [`examples/minimal.opf.json`](examples/minimal.opf.json)
- **Playground:** [open-patterns.org/playground](https://open-patterns.org/playground/), to view OPF and DXF files in the browser
- **For JavaScript and TypeScript:** [`@open-patterns/opf`](packages/opf), with types, schemas, the taxonomy and a validator

## Repository layout

| Path                  | Contents                                                              |
| --------------------- | --------------------------------------------------------------------- |
| `SPEC.md`             | The specification. The single source for the website's spec page.     |
| `TAXONOMY.md`         | The taxonomy: principles, versioning, and vocabulary tables generated from `taxonomy/`. |
| `ECOSYSTEM.md`        | Tools and libraries that work with OPF. The website's ecosystem page.  |
| `ROADMAP.md`          | Planned versions of the format, the taxonomy and the tools.            |
| `schema/`             | JSON Schemas: `opf.schema.json` for the current version, `opf-<version>.schema.json` for earlier ones. |
| `taxonomy/`           | The machine-readable taxonomy, `opf-taxonomy.json`.                    |
| `examples/`           | Conformant example documents. `minimal.opf.json` is Appendix A of the spec. |
| `packages/opf/`       | The npm package `@open-patterns/opf`: types generated from `schema/`, the schemas and taxonomy as data, and the validator (schema of the document's version, the semantic rules of SPEC.md §11.2, classification values against the taxonomy). |
| `scripts/check.mjs`   | Command-line checker over the package's validator, plus the repository's consistency checks. |
| `scripts/taxonomy-tables.mjs` | Regenerates the vocabulary tables of `TAXONOMY.md`.            |
| `site/`               | Static site generator for GitHub Pages (renders the four documents).  |
| `site/playground/`    | The app of the website's [playground](https://open-patterns.org/playground/), which shows OPF and DXF files with `opf-react` and `dxf2opf`. |

## Validating a document

```bash
npm install
npm run check -- path/to/style.opf.json
```

In code, use `validate` from [`@open-patterns/opf/validate`](packages/opf). The checker selects the schema by the document's `version`, then reports violations of the semantic rules (SPEC.md §11.2) that a JSON Schema cannot express, including classification values that the declared taxonomy version does not define. With no arguments, it checks `examples/` and the repository's consistency: Appendix A of `SPEC.md` matches `examples/minimal.opf.json`, and the tables in `TAXONOMY.md` match `taxonomy/opf-taxonomy.json`.

## Website

The site is generated from `SPEC.md`, the schema and the examples, and is deployed to GitHub Pages by [`.github/workflows/pages.yml`](.github/workflows/pages.yml) on every push to `main`.

```bash
npm run build      # writes dist/
npm run preview    # serves dist/ at http://localhost:4321/open-pattern-format/
```

`SITE_BASE` sets the URL path the site is served under (default `/open-pattern-format/`; use `/` for a custom domain). In CI it comes from `actions/configure-pages`.

The playground is bundled with the validator of this repository, and with `opf-react` and `dxf2opf` from npm. Raise their versions in `package.json` to publish a new viewer or converter there. After a new OPF version, this has to wait until both support it.

## Changing the specification

1. Edit `SPEC.md`, and `schema/opf.schema.json` when the structure changes. The schema is authoritative for structure (SPEC.md §10). Before changing the structure of a released version, keep its schema as `schema/opf-<version>.schema.json`.
2. To change the vocabulary, edit `taxonomy/opf-taxonomy.json` and run `node scripts/taxonomy-tables.mjs`.
3. Follow the versioning rules in SPEC.md §12, which also apply to the taxonomy: a change to released normative text, schema or vocabulary needs a new version, and a breaking change must be listed.
4. Run `npm test`. It builds and tests the package, runs the checker and builds the site. The package's types and data are generated from `schema/` and `taxonomy/`, so they follow automatically.

## Implementations

- [`@open-patterns/opf`](packages/opf): types, schemas, taxonomy and validator for JavaScript and TypeScript.
- [`opf-cli`](https://github.com/open-patterns-org/opf-cli): one command to verify, summarize, convert and draw OPF documents, for people, scripts and coding agents.
- [`dxf2opf`](https://github.com/open-patterns-org/dxf2opf): converts ASTM/AAMA DXF patterns to OPF documents.
- [`opf2dxf`](https://github.com/open-patterns-org/opf2dxf): converts OPF documents to ASTM/AAMA DXF patterns for pattern CAD systems.
- [`opf2svg`](https://github.com/open-patterns-org/opf2svg): draws OPF documents as SVG at true scale, with every size, seams, topstitches and classification.
- [`opf-react`](https://github.com/open-patterns-org/opf-react): shows OPF documents in React apps, with the parts to build your own viewer. Try it in the [playbook](https://open-patterns-org.github.io/opf-react/).

## License

The specification, the taxonomy and the other documentation (`SPEC.md`, `TAXONOMY.md`, `ECOSYSTEM.md`, `ROADMAP.md`, `taxonomy/`, `examples/`) are licensed under [CC BY 4.0](LICENSE-SPEC). The JSON Schemas, scripts and website code are licensed under [Apache 2.0](LICENSE).

Copyright 2026 PixaScale GmbH.
