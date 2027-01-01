import { useRef } from 'react';
import { Minus, Plus } from 'lucide-react';
import { useZoom } from '@docx-editor.dev/react';

/** Shows the whole page width on a phone, however small, so nothing is cut off. */
export const FIT_PAGE = { type: 'fit', fit: 'pageWidth', minZoom: 0.25, maxZoom: 1 } as const;

const STEPS = [0.75, 1, 1.25, 1.5, 2];

/** A point on a page, as fractions of the page's size, so it still holds after zooming. */
interface PagePoint {
  page: number;
  across: number;
  down: number;
}

const getScroller = () => document.querySelector<HTMLElement>('.docx-editor__scroll-container');

const getPageRects = (scroller: HTMLElement) =>
  [...scroller.querySelectorAll('.docx-page')].map((page) => page.getBoundingClientRect());

function toPagePoint(x: number, y: number, pages: DOMRect[]): PagePoint | null {
  const page = pages.findIndex((rect) => rect.bottom > y);
  if (page < 0) return null;
  const rect = pages[page];
  return { page, across: (x - rect.left) / rect.width, down: (y - rect.top) / rect.height };
}

function toScreen(point: PagePoint, pages: DOMRect[]) {
  const rect = pages[point.page];
  return rect && { x: rect.left + point.across * rect.width, y: rect.top + point.down * rect.height };
}

/** Large zoom buttons for phones, where the page starts small and the toolbar hides its zoom. */
export function PhoneZoom() {
  const { zoom, isFit, setZoom, setMode } = useZoom();
  const lastCaretRef = useRef<PagePoint | null>(null);
  const releaseTimerRef = useRef<number | undefined>(undefined);
  const larger = STEPS.find((step) => step > zoom + 0.01);
  const smaller = STEPS.filter((step) => step < zoom - 0.01).pop();
  const button =
    'w-12 h-11 flex items-center justify-center cursor-pointer active:bg-slate-100 disabled:opacity-40';

  /**
   * Stops the keyboard opening over the buttons. The editor takes the focus back as it redraws, so
   * it is released once that is done. The next tap in the document opens the keyboard as usual.
   */
  const holdKeyboardClosed = () => {
    const content = document.querySelector<HTMLElement>('.docx-pages');
    if (!content) return;
    content.inputMode = 'none';
    content.blur();
    window.clearTimeout(releaseTimerRef.current);
    releaseTimerRef.current = window.setTimeout(() => {
      content.blur();
      content.removeAttribute('inputmode');
    }, 400);
  };

  /**
   * Keeps the caret still while zooming, or else the top left of the view. The editor keeps the
   * middle of the screen still, which is empty on a short document.
   */
  const zoomInPlace = (applyZoom: () => void) => {
    const scroller = getScroller();
    if (!scroller) {
      applyZoom();
      return;
    }
    const view = scroller.getBoundingClientRect();
    const pages = getPageRects(scroller);
    const isOnScreen = (x: number, y: number) =>
      x >= view.left && x <= view.right && y >= view.top && y <= view.bottom;

    const caret = scroller.querySelector('.docx-editor-one-surface__caret')?.getBoundingClientRect();
    if (caret?.height) lastCaretRef.current = toPagePoint(caret.left, caret.top, pages);

    let point = lastCaretRef.current;
    let before = point && toScreen(point, pages);
    if (!before || !isOnScreen(before.x, before.y)) {
      const firstVisible = pages.find((rect) => rect.bottom > view.top);
      before = firstVisible
        ? { x: Math.max(view.left, firstVisible.left), y: Math.max(view.top, firstVisible.top) }
        : null;
      point = before && toPagePoint(before.x, before.y, pages);
    }

    if (window.matchMedia('(pointer: coarse)').matches) holdKeyboardClosed();
    applyZoom();

    const after = point && toScreen(point, getPageRects(scroller));
    if (!before || !after) return;
    scroller.scrollLeft += after.x - before.x;
    scroller.scrollTop += after.y - before.y;
  };

  return (
    <div
      role="group"
      aria-label="Zoom"
      // Keeps the caret in the document when a mouse is used
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center rounded-full overflow-hidden bg-surface text-slate-700 border border-slate-200 shadow-lg"
    >
      <button
        type="button"
        aria-label="Zoom out"
        disabled={isFit}
        onClick={() => zoomInPlace(() => (smaller ? setZoom(smaller) : setMode(FIT_PAGE)))}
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
        onClick={() => larger && zoomInPlace(() => setZoom(larger))}
        className={button}
      >
        <Plus className="w-5 h-5" />
      </button>
    </div>
  );
}
