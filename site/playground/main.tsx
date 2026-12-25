// The app on the Playground page. site/build.mjs bundles it; the page around it comes from there too.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { AnyOpfDocument } from '@open-patterns/opf';
import { PatternViewer } from '@open-patterns/opf-react';
import { readPattern, type Result } from './read';
import tee from './tee.opf.json';

interface Shown {
  name: string;
  document: AnyOpfDocument;
  converted: boolean;
  notes: string[];
}

const EXAMPLE: Shown = {
  name: 'Example: T-shirt',
  document: tee as unknown as AnyOpfDocument,
  converted: false,
  notes: [],
};
/** A broken file can have thousands of errors. */
const MAX_DETAILS = 100;

function Details({ items }: { items: string[] }) {
  return (
    <ul>
      {items.slice(0, MAX_DETAILS).map((item, i) => (
        <li key={i}>{item}</li>
      ))}
      {items.length > MAX_DETAILS && <li>… and {items.length - MAX_DETAILS} more</li>}
    </ul>
  );
}

const carriesFiles = (event: DragEvent): boolean => !!event.dataTransfer?.types.includes('Files');

/** Files can be dropped anywhere on the page. Returns whether one is being dragged over it. */
function useFileDrop(onFile: (file: File) => void): boolean {
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    const listeners = new AbortController();
    const { signal } = listeners;
    const over = (event: DragEvent): void => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      setDragging(true);
    };
    const leave = (event: DragEvent): void => {
      // Null when the pointer leaves the page, and not only an element of it.
      if (!event.relatedTarget) setDragging(false);
    };
    const drop = (event: DragEvent): void => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      setDragging(false);
      const file = event.dataTransfer?.files[0];
      if (file) onFile(file);
    };
    window.addEventListener('dragover', over, { signal });
    window.addEventListener('dragleave', leave, { signal });
    window.addEventListener('drop', drop, { signal });
    return () => listeners.abort();
  }, [onFile]);
  return dragging;
}

function Playground() {
  const [shown, setShown] = useState(EXAMPLE);
  const [failure, setFailure] = useState<{ name: string; reason: string; details: string[] } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef(0);

  const open = useCallback(async (file: File) => {
    const request = ++latest.current;
    const result = await readPattern(file).catch(
      (error): Result => ({ ok: false, reason: 'This file could not be read.', details: [String(error)] }),
    );
    // Another file was opened in the meantime.
    if (request !== latest.current) return;
    if (result.ok) {
      const { document, converted, notes } = result;
      setShown({ name: file.name, document, converted, notes });
      setFailure(null);
    } else {
      setFailure({ name: file.name, reason: result.reason, details: result.details });
    }
  }, []);
  const dragging = useFileDrop(open);

  const showExample = (): void => {
    latest.current++;
    setShown(EXAMPLE);
    setFailure(null);
  };

  return (
    <>
      <div className="playground-bar">
        <h1>Playground</h1>
        <button type="button" className="button primary" onClick={() => input.current?.click()}>
          Open OPF or DXF file
        </button>
        <input
          ref={input}
          type="file"
          accept=".json,.opf,.dxf"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            // So that the same file can be opened again after a change.
            event.target.value = '';
            if (file) void open(file);
          }}
        />
        {shown !== EXAMPLE && (
          <button type="button" className="button" onClick={showExample}>
            Show example
          </button>
        )}
        <span className="playground-file" role="status">
          <span className="playground-name">{shown.name}</span>
          {shown.converted && <span>converted from DXF</span>}
        </span>
        {shown.notes.length > 0 && (
          <details key={shown.name} className="playground-notes">
            <summary>
              {shown.notes.length} {shown.notes.length === 1 ? 'note' : 'notes'}
            </summary>
            <Details items={shown.notes} />
          </details>
        )}
        <span className="playground-hint">Or drop a file on the page. Files stay in your browser.</span>
      </div>
      {failure && (
        <div className="playground-error" role="alert">
          <div>
            <strong>{failure.name}:</strong> {failure.reason}
            <Details items={failure.details} />
          </div>
          <button type="button" className="button" onClick={() => setFailure(null)}>
            Dismiss
          </button>
        </div>
      )}
      <div className="playground-viewer">
        <PatternViewer data={shown.document} />
        {dragging && <div className="playground-drop">Drop an OPF or DXF file to open it</div>}
      </div>
    </>
  );
}

createRoot(document.getElementById('main')!).render(<Playground />);
