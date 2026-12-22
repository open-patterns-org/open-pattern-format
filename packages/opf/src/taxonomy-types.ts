/** The structure of an OPF Garment Taxonomy document (TAXONOMY.md). */
export interface TaxonomyValue {
  id: string;
  label?: string;
  definition?: string;
}

export interface TaxonomyAttribute {
  definition: string;
  values: TaxonomyValue[];
}

export interface PieceGroup extends TaxonomyValue {
  roles: TaxonomyValue[];
}

export interface Taxonomy {
  $id: string;
  title: string;
  version: string;
  description?: string;
  pieceGroups: PieceGroup[];
  pieceAttributes: Record<string, TaxonomyAttribute>;
  garmentCategory: TaxonomyAttribute;
  garmentAttributes: Record<string, TaxonomyAttribute>;
}
