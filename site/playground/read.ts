import type { AnyOpfDocument } from '@open-patterns/opf';
import { validate } from '@open-patterns/opf/validate';
import { convertDxf, DxfError, type Diagnostic } from '@open-patterns/dxf2opf';

/** A file that was read: a document to show, or the reasons why there is none. */
export type Result =
  | { ok: true; document: AnyOpfDocument; converted: boolean; notes: string[] }
  | { ok: false; reason: string; details: string[] };

const describe = ({ piece, size, message }: Diagnostic): string => {
  const about = [piece, size].filter(Boolean).join(', ');
  return about ? `${about}: ${message}` : message;
};

/** Reads an OPF or DXF file. DXF is converted; both are validated, because the viewer expects a valid document. */
export async function readPattern(file: File): Promise<Result> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const text = new TextDecoder().decode(bytes);
  // By content, because the names of files are not reliable. A DXF file never starts with a brace.
  return /^\s*[{[]/.test(text) || /\.json$/i.test(file.name) ? readOpf(text) : readDxf(bytes);
}

function readOpf(text: string): Result {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch (error) {
    return { ok: false, reason: 'This file is not valid JSON.', details: [(error as Error).message] };
  }
  const { valid, errors, warnings } = validate(document);
  if (!valid) return { ok: false, reason: 'This is not a valid OPF document.', details: errors };
  return { ok: true, document: document as AnyOpfDocument, converted: false, notes: warnings };
}

function readDxf(bytes: Uint8Array): Result {
  try {
    const { document, diagnostics } = convertDxf(bytes);
    const failures = diagnostics.filter((d) => d.severity === 'error').map(describe);
    if (failures.length) return { ok: false, reason: 'This DXF file has no pattern to show.', details: failures };
    const { valid, errors } = validate(document);
    if (!valid) return { ok: false, reason: 'This DXF file does not convert to a valid OPF document.', details: errors };
    return { ok: true, document, converted: true, notes: diagnostics.map(describe) };
  } catch (error) {
    if (!(error instanceof DxfError)) throw error;
    return { ok: false, reason: 'This is neither an OPF document nor an ASTM/AAMA DXF file.', details: [error.message] };
  }
}
