import { Minus, Plus } from 'lucide-react';
import { useZoom } from '@docx-editor.dev/react';

/** Shows the whole page width on a phone, however small, so nothing is cut off. */
export const FIT_PAGE = { type: 'fit', fit: 'pageWidth', minZoom: 0.25, maxZoom: 1 } as const;

const STEPS = [0.75, 1, 1.25, 1.5, 2];

/** Large zoom buttons for phones, where the page starts small and the toolbar hides its zoom. */
export function PhoneZoom() {
  const { zoom, isFit, setZoom, setMode } = useZoom();
  const larger = STEPS.find((step) => step > zoom + 0.01);
  const smaller = STEPS.filter((step) => step < zoom - 0.01).pop();
  const button =
    'w-12 h-11 flex items-center justify-center cursor-pointer active:bg-slate-100 disabled:opacity-40';

  return (
    <div
      role="group"
      aria-label="Zoom"
      // Keeps the caret in the document, so the keyboard stays open
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center rounded-full overflow-hidden bg-surface text-slate-700 border border-slate-200 shadow-lg"
    >
      <button
        type="button"
        aria-label="Zoom out"
        disabled={isFit}
        onClick={() => (smaller ? setZoom(smaller) : setMode(FIT_PAGE))}
        className={button}
      >
        <Minus className="w-5 h-5" />
      </button>
      <span aria-live="polite" className="w-12 text-center text-sm font-medium tabular-nums select-none">
        {Math.round(zoom * 100)}%
      </span>
      <button
        type="button"
        aria-label="Zoom in"
        disabled={!larger}
        onClick={() => larger && setZoom(larger)}
        className={button}
      >
        <Plus className="w-5 h-5" />
      </button>
    </div>
  );
}
