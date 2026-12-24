import React, { useEffect, useRef } from 'react';
import type * as pdfjsLib from 'pdfjs-dist';
import { RotateCw, Trash2, Plus } from 'lucide-react';
import type { PageMeta } from '../types/pdf';
import { getEffectivePageSize } from '../utils/pdfEngine';

interface PageThumbnailRailProps {
  pdfProxy: pdfjsLib.PDFDocumentProxy | null;
  pages: PageMeta[];
  activePageId: string | null;
  annotationCountByPage: Record<string, number>;
  formFieldCount: number;
  onSelectPage: (pageId: string) => void;
  onRotatePage: (pageId: string) => void;
  onDeletePage: (pageId: string) => void;
  onAddBlankPage: () => void;
}

interface ThumbnailItemProps {
  pdfProxy: pdfjsLib.PDFDocumentProxy | null;
  pageMeta: PageMeta;
  pageNumber: number;
  isActive: boolean;
  editCount: number;
  canDelete: boolean;
  onSelect: () => void;
  onRotate: () => void;
  onDelete: () => void;
}

const ThumbnailItem: React.FC<ThumbnailItemProps> = ({
  pdfProxy,
  pageMeta,
  pageNumber,
  isActive,
  editCount,
  canDelete,
  onSelect,
  onRotate,
  onDelete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const itemRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = React.useState(pageNumber <= 6);
  const { width, height } = getEffectivePageSize(pageMeta);
  const thumbWidth = 148;
  const thumbHeight = Math.round((height / Math.max(1, width)) * thumbWidth);

  useEffect(() => {
    const el = itemRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setIsVisible(true);
      },
      { rootMargin: '400px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isVisible) return;
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    async function renderThumb() {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.ceil(thumbWidth * dpr);
      canvas.height = Math.ceil(thumbHeight * dpr);

      if (pageMeta.sourcePageIndex === null || !pdfProxy) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        return;
      }

      try {
        const pdfPage = await pdfProxy.getPage(pageMeta.sourcePageIndex + 1);
        if (cancelled) return;
        const totalRotation = (pdfPage.rotate + pageMeta.addedRotation) % 360;
        const baseViewport = pdfPage.getViewport({ scale: 1, rotation: totalRotation });
        const scale = (thumbWidth * dpr) / baseViewport.width;
        const viewport = pdfPage.getViewport({ scale, rotation: totalRotation });

        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);

        renderTask = pdfPage.render({
          canvas,
          viewport,
        });
        await renderTask.promise;
      } catch {
        // Ignore cancelled renders during rapid updates
      }
    }

    renderThumb();
    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [isVisible, pdfProxy, pageMeta.sourcePageIndex, pageMeta.addedRotation, thumbWidth, thumbHeight]);

  return (
    <div
      ref={itemRef}
      className={`group relative rounded-lg p-2 transition-colors ${
        isActive ? 'bg-blue-50/70' : 'hover:bg-slate-100/80'
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        className="w-full flex flex-col items-center cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] rounded"
      >
        <div
          className={`relative bg-white overflow-hidden rounded border transition-all ${
            isActive
              ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/20'
              : 'border-slate-200 group-hover:border-slate-300'
          }`}
          style={{ width: thumbWidth, height: thumbHeight }}
        >
          <canvas
            ref={canvasRef}
            className="w-full h-full block"
          />
        </div>

        <div className="w-full mt-2 px-1 flex items-center justify-between text-xs">
          <span
            className={`font-mono tabular-nums ${
              isActive ? 'font-semibold text-[#1D4ED8]' : 'text-slate-600'
            }`}
          >
            {String(pageNumber).padStart(2, '0')}
          </span>
          {editCount > 0 && (
            <span className="text-[11px] text-slate-500 tabular-nums">
              {editCount} {editCount === 1 ? 'edit' : 'edits'}
            </span>
          )}
        </div>
      </button>

      {/* Subtle page utility actions on hover/focus */}
      <div className="absolute top-3 right-3 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
        <button
          type="button"
          title="Rotate 90° clockwise"
          aria-label={`Rotate page ${pageNumber} clockwise`}
          onClick={(e) => {
            e.stopPropagation();
            onRotate();
          }}
          className="w-6 h-6 rounded bg-white/95 border border-slate-200 shadow-xs flex items-center justify-center text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <RotateCw className="w-3 h-3" />
        </button>
        {canDelete && (
          <button
            type="button"
            title="Delete page"
            aria-label={`Delete page ${pageNumber}`}
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="w-6 h-6 rounded bg-white/95 border border-slate-200 shadow-xs flex items-center justify-center text-slate-600 hover:text-red-600 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  );
};

export const PageThumbnailRail: React.FC<PageThumbnailRailProps> = ({
  pdfProxy,
  pages,
  activePageId,
  annotationCountByPage,
  formFieldCount,
  onSelectPage,
  onRotatePage,
  onDeletePage,
  onAddBlankPage,
}) => {
  return (
    <aside
      aria-label="Document pages"
      className="hidden lg:flex w-[204px] shrink-0 bg-white border-r border-slate-200/90 flex-col h-full select-none"
    >
      <div className="px-4 py-3 border-b border-slate-200/80 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-700">Pages</span>
        <span className="text-xs font-mono text-slate-500 tabular-nums">{pages.length}</span>
      </div>

      {formFieldCount > 0 && (
        <div className="px-4 py-2.5 border-b border-slate-200/80 bg-blue-50/40 text-xs text-slate-600">
          <span className="font-mono font-medium text-[#1D4ED8] tabular-nums">{formFieldCount}</span>{' '}
          fillable form {formFieldCount === 1 ? 'field' : 'fields'} detected
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {pages.map((p, idx) => (
          <ThumbnailItem
            key={p.id}
            pdfProxy={pdfProxy}
            pageMeta={p}
            pageNumber={idx + 1}
            isActive={p.id === activePageId}
            editCount={annotationCountByPage[p.id] || 0}
            canDelete={pages.length > 1}
            onSelect={() => onSelectPage(p.id)}
            onRotate={() => onRotatePage(p.id)}
            onDelete={() => onDeletePage(p.id)}
          />
        ))}
      </div>

      <div className="p-3 border-t border-slate-200/80">
        <button
          type="button"
          onClick={onAddBlankPage}
          className="w-full py-2 px-3 rounded-lg border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Blank Page
        </button>
      </div>
    </aside>
  );
};
