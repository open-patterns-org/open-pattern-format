/**
 * @open-patterns/opf — TypeScript types, versions and taxonomy ids of the Open Pattern Format.
 *
 * The top-level types describe the current OPF version. Types of every supported version are
 * also available by namespace, e.g. `Opf04.OpfDocument`.
 *
 * Schemas, taxonomy data and validation are in the subpaths `@open-patterns/opf/schema`,
 * `@open-patterns/opf/taxonomy` and `@open-patterns/opf/validate`, so that importing types
 * loads nothing else.
 */
export * from './generated/types-0.5.0.js';
export type * as Opf05 from './generated/types-0.5.0.js';
export type * as Opf04 from './generated/types-0.4.0.js';
export { OPF_VERSION, OPF_VERSIONS, type OpfVersion } from './generated/versions.js';
export type {
  GarmentAttributeValues,
  GarmentCategoryId,
  PieceAttributeValues,
  PieceGroupId,
  PieceRoleIds,
} from './generated/taxonomies.js';
export type { PieceGroup, Taxonomy, TaxonomyAttribute, TaxonomyValue } from './taxonomy-types.js';

import type { OpfDocument as Opf04Document } from './generated/types-0.4.0.js';
import type { OpfDocument as Opf05Document } from './generated/types-0.5.0.js';

/** A document of any OPF version this package supports. */
export type AnyOpfDocument = Opf04Document | Opf05Document;

/** Where a classification or seam comes from (SPEC.md §9.5). */
export type Source = 'authored' | 'derived' | 'inferred';

/** True for extension values, which start with `x-` (SPEC.md §9.6). */
export function isExtension(value: string): boolean {
  return value.startsWith('x-');
}
