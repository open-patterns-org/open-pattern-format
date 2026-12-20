# Open Pattern Format (OPF)

OPF is an open, JSON-based interchange format for 2D apparel patterns: the pieces of a garment, every size they are graded into, and how they are sewn together. It is designed as a modern replacement for DXF with the ASTM D6673 / AAMA-292 conventions.

- **Specification:** [`SPEC.md`](SPEC.md) (version 0.4.0, draft)
- **JSON Schema:** [`schema/opf.schema.json`](schema/opf.schema.json) (JSON Schema 2020-12)
- **Example:** [`examples/minimal.opf.json`](examples/minimal.opf.json)

## Repository layout

| Path                  | Contents                                                              |
| --------------------- | --------------------------------------------------------------------- |
| `SPEC.md`             | The specification. The single source for the website's spec page.     |
| `schema/`             | The normative JSON Schema of the current version.                     |
| `examples/`           | Conformant example documents. `minimal.opf.json` is Appendix A of the spec. |
| `scripts/check.mjs`   | Conformance checker: schema validation plus the semantic rules of §10.2. |
| `site/`               | Static site generator for GitHub Pages (renders `SPEC.md`).            |

## Validating a document

```bash
npm install
node scripts/check.mjs path/to/style.opf.json
```

The checker reports schema errors and violations of the semantic rules (SPEC.md §10.2) that a JSON Schema cannot express. With no arguments, it checks `examples/` and verifies that Appendix A of `SPEC.md` matches `examples/minimal.opf.json`.

## Website

The site is generated from `SPEC.md`, the schema and the examples, and is deployed to GitHub Pages by [`.github/workflows/pages.yml`](.github/workflows/pages.yml) on every push to `main`.

```bash
npm run build      # writes dist/
npm run preview    # serves dist/ at http://localhost:4321/open-pattern-format/
```

`SITE_BASE` sets the URL path the site is served under (default `/open-pattern-format/`; use `/` for a custom domain). In CI it comes from `actions/configure-pages`.

## Changing the specification

1. Edit `SPEC.md`, and `schema/opf.schema.json` when the structure changes. The schema is authoritative for structure (SPEC.md §9).
2. Follow the versioning rules in SPEC.md §11: a change to released normative text or schema needs a new version, and a breaking change must be listed in the "Changes" section.
3. Run `npm test`. It runs the checker and builds the site.

## Implementations

- [`astm-parser`](https://github.com/ksons/astm-parser): ASTM DXF → OPF parser, OPF → SVG, semantic diff, React viewer and CLI.
