import React, { useEffect, useRef, useState } from 'react';
import type * as pdfjsLib from 'pdfjs-dist';
import { Copy, Trash2, Move, Pencil } from 'lucide-react';
import type {
  AcroFormFieldWidget,
  DrawPoint,
  PageMeta,
  PdfAnnotation,
  PdfFontFamily,
  SavedSignature,
  TextAnnotation,
  ToolDefaults,
  ToolType,
} from '../types/pdf';
import { getEffectivePageSize } from '../utils/pdfEngine';

interface PdfPageCanvasProps {
  pdfProxy: pdfjsLib.PDFDocumentProxy | null;
  pageMeta: PageMeta;
  pageNumber: number;
  scale: number;
  activeTool: ToolType;
  toolDefaults: ToolDefaults;
  activeSignature: SavedSignature | null;
  annotations: PdfAnnotation[];
  formWidgets: AcroFormFieldWidget[];
  formValues: Record<string, string | boolean>;
  selectedId: string | null;
  editingTextId: string | null;
  onSelectAnnotation: (id: string | null) => void;
  onStartEditText: (id: string | null) => void;
  onAddAnnotation: (annot: PdfAnnotation, autoEdit?: boolean) => void;
  onUpdateAnnotation: (id: string, patch: Partial<PdfAnnotation>, commitHistory?: boolean) => void;
  onDeleteAnnotation: (id: string) => void;
  onDuplicateAnnotation: (id: string) => void;
  onPruneEmptyText: (exceptId?: string | null) => void;
  onFormValueChange: (fieldName: string, value: string | boolean) => void;
  onRequestSignatureModal: () => void;
  onCommitHistorySnapshot: () => void;
  pageContainerRef?: (el: HTMLDivElement | null) => void;
}

function getCssFontFamily(family: PdfFontFamily): string {
  if (family === 'times') return '"Times New Roman", Times, Georgia, serif';
  if (family === 'courier') return '"Courier New", Courier, monospace';
  return 'Helvetica, Arial, "DM Sans", sans-serif';
}

function formatTodayDate(format: ToolDefaults['dateFormat']): string {
  const now = new Date();
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  if (format === 'MM/DD/YYYY') return `${mm}/${dd}/${yyyy}`;
  if (format === 'YYYY-MM-DD') return `${yyyy}-${mm}-${dd}`;
  if (format === 'DD/MM/YYYY') return `${dd}/${mm}/${yyyy}`;
  return `${months[now.getMonth()]} ${now.getDate()}, ${yyyy}`;
}

function transformWidgetRectForAddedRotation(
  w: AcroFormFieldWidget,
  baseWidth: number,
  baseHeight: number,
  addedRotation: number
): { x: number; y: number; width: number; height: number } {
  const rot = ((addedRotation % 360) + 360) % 360;
  if (rot === 90) {
    return {
      x: baseHeight - (w.y + w.height),
      y: w.x,
      width: w.height,
      height: w.width,
    };
  }
  if (rot === 180) {
    return {
      x: baseWidth - (w.x + w.width),
      y: baseHeight - (w.y + w.height),
      width: w.width,
      height: w.height,
    };
  }
  if (rot === 270) {
    return {
      x: w.y,
      y: baseWidth - (w.x + w.width),
      width: w.height,
      height: w.width,
    };
  }
  return { x: w.x, y: w.y, width: w.width, height: w.height };
}

function buildSvgPath(points: DrawPoint[], scale: number): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x * scale} ${p.y * scale} L ${p.x * scale + 0.1} ${p.y * scale + 0.1}`;
  }
  let d = `M ${points[0].x * scale} ${points[0].y * scale}`;
  for (let i = 1; i < points.length; i++) {
    d += ` L ${points[i].x * scale} ${points[i].y * scale}`;
  }
  return d;
}

export const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  pdfProxy,
  pageMeta,
  pageNumber,
  scale,
  activeTool,
  toolDefaults,
  activeSignature,
  annotations,
  formWidgets,
  formValues,
  selectedId,
  editingTextId,
  onSelectAnnotation,
  onStartEditText,
  onAddAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onDuplicateAnnotation,
  onPruneEmptyText,
  onFormValueChange,
  onRequestSignatureModal,
  onCommitHistorySnapshot,
  pageContainerRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  // Lazy visibility tracking so 19+ page PDFs render smoothly without locking the main thread
  const [isNearViewport, setIsNearViewport] = useState<boolean>(pageNumber <= 3);

  const { width: pageWidth, height: pageHeight } = getEffectivePageSize(pageMeta);
  const displayWidth = Math.round(pageWidth * scale);
  const displayHeight = Math.round(pageHeight * scale);

  // Live creation preview states (drag-to-draw or drag-to-rect)
  const [draftRect, setDraftRect] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
    tool: 'highlight' | 'whiteout';
  } | null>(null);
  const [draftDrawPoints, setDraftDrawPoints] = useState<DrawPoint[] | null>(null);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setIsNearViewport(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsNearViewport(true);
        }
      },
      { rootMargin: '900px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Render high-DPI PDF page via pdf.js when near viewport
  useEffect(() => {
    if (!isNearViewport) return;

    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    async function renderPage() {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (pageMeta.sourcePageIndex === null || !pdfProxy) {
        canvas.width = Math.ceil(displayWidth * dpr);
        canvas.height = Math.ceil(displayHeight * dpr);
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
        const viewport = pdfPage.getViewport({ scale: scale * dpr, rotation: totalRotation });

        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);

        renderTask = pdfPage.render({
          canvas,
          viewport,
        });
        await renderTask.promise;
      } catch {
        // Ignore cancelled render promises when user zooms rapidly
      }
    }

    renderPage();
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
  }, [
    isNearViewport,
    pdfProxy,
    pageMeta.sourcePageIndex,
    pageMeta.addedRotation,
    scale,
    displayWidth,
    displayHeight,
  ]);

  const clientToPdfPoint = (clientX: number, clientY: number): { x: number; y: number } => {
    const el = overlayRef.current!;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(pageWidth, (clientX - rect.left) / scale));
    const y = Math.max(0, Math.min(pageHeight, (clientY - rect.top) / scale));
    return { x, y };
  };

  // Dragging an existing annotation (or clicking to edit text if not dragged)
  const startDragAnnotation = (e: React.PointerEvent, annot: PdfAnnotation) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    // Prevent native mousedown focus steal so text editing can activate cleanly
    e.preventDefault();

    onPruneEmptyText(annot.id);
    onSelectAnnotation(annot.id);
    if (annot.type !== 'text' || editingTextId !== annot.id) {
      onStartEditText(null);
    }

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origX = annot.x;
    const origY = annot.y;
    const origPoints = annot.type === 'draw' ? annot.points : null;
    let moved = false;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startClientX) / scale;
      const dy = (ev.clientY - startClientY) / scale;
      if (!moved && Math.hypot(dx, dy) < 3) return;
      if (!moved) {
        onCommitHistorySnapshot();
        moved = true;
      }

      const nextX = Math.max(0, Math.min(pageWidth - annot.width, origX + dx));
      const nextY = Math.max(0, Math.min(pageHeight - annot.height, origY + dy));

      if (annot.type === 'draw' && origPoints) {
        const appliedDx = nextX - origX;
        const appliedDy = nextY - origY;
        onUpdateAnnotation(
          annot.id,
          {
            x: nextX,
            y: nextY,
            points: origPoints.map((p) => ({ x: p.x + appliedDx, y: p.y + appliedDy })),
          },
          false
        );
      } else {
        onUpdateAnnotation(annot.id, { x: nextX, y: nextY }, false);
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      // In Text mode, a clean click (no drag) on an existing text box immediately enters edit mode
      if (!moved && annot.type === 'text' && activeTool === 'text') {
        onStartEditText(annot.id);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Resizing an existing annotation from bottom-right corner
  const startResizeAnnotation = (
    e: React.PointerEvent,
    annot: PdfAnnotation,
    lockAspect: boolean
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    onCommitHistorySnapshot();

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origW = annot.width;
    const origH = annot.height;
    const ratio = origW / Math.max(1, origH);

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startClientX) / scale;
      const dy = (ev.clientY - startClientY) / scale;

      let nextW = Math.max(16, Math.min(pageWidth - annot.x, origW + dx));
      let nextH = Math.max(14, Math.min(pageHeight - annot.y, origH + dy));

      if (lockAspect) {
        nextH = Math.max(14, nextW / ratio);
        if (annot.y + nextH > pageHeight) {
          nextH = pageHeight - annot.y;
          nextW = nextH * ratio;
        }
      }

      onUpdateAnnotation(annot.id, { width: nextW, height: nextH }, false);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Canvas pointer down for placing new annotations or clearing selection
  const handlePagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;

    const pt = clientToPdfPoint(e.clientX, e.clientY);

    if (activeTool === 'select') {
      onPruneEmptyText(null);
      onSelectAnnotation(null);
      onStartEditText(null);
      return;
    }

    if (activeTool === 'text') {
      // CRITICAL: prevent browser default focus shift on mousedown so the newly
      // mounted textarea retains focus instead of immediately blurring!
      e.preventDefault();
      onPruneEmptyText(null);

      const defaultW = Math.min(240, Math.max(120, pageWidth - pt.x - 16));
      const lineH = Math.ceil(toolDefaults.fontSize * 1.45);
      const newAnnot: TextAnnotation = {
        id: `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'text',
        pageId: pageMeta.id,
        x: Math.max(4, Math.min(pageWidth - 60, pt.x - 2)),
        y: Math.max(4, Math.min(pageHeight - lineH, pt.y - toolDefaults.fontSize * 0.55)),
        width: defaultW,
        height: lineH + 4,
        text: '',
        fontSize: toolDefaults.fontSize,
        fontFamily: toolDefaults.fontFamily,
        color: toolDefaults.textColor,
        bold: toolDefaults.bold,
        italic: toolDefaults.italic,
        backgroundColor: toolDefaults.textBackground,
      };
      onAddAnnotation(newAnnot, true);
      return;
    }

    if (activeTool === 'date') {
      e.preventDefault();
      onPruneEmptyText(null);
      const dateStr = formatTodayDate(toolDefaults.dateFormat);
      const estW = Math.max(96, dateStr.length * toolDefaults.fontSize * 0.62 + 12);
      const lineH = Math.ceil(toolDefaults.fontSize * 1.45);
      const newAnnot: TextAnnotation = {
        id: `date-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'text',
        pageId: pageMeta.id,
        x: Math.max(4, Math.min(pageWidth - estW, pt.x - 6)),
        y: Math.max(4, Math.min(pageHeight - lineH, pt.y - toolDefaults.fontSize * 0.55)),
        width: estW,
        height: lineH + 4,
        text: dateStr,
        fontSize: toolDefaults.fontSize,
        fontFamily: toolDefaults.fontFamily,
        color: toolDefaults.textColor,
        bold: toolDefaults.bold,
        italic: toolDefaults.italic,
        backgroundColor: toolDefaults.textBackground,
      };
      onAddAnnotation(newAnnot, false);
      return;
    }

    if (activeTool === 'check') {
      e.preventDefault();
      onPruneEmptyText(null);
      const size = 18;
      onAddAnnotation({
        id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'check',
        pageId: pageMeta.id,
        x: Math.max(2, Math.min(pageWidth - size, pt.x - size / 2)),
        y: Math.max(2, Math.min(pageHeight - size, pt.y - size / 2)),
        width: size,
        height: size,
        symbol: toolDefaults.checkSymbol,
        color: toolDefaults.checkColor,
      });
      return;
    }

    if (activeTool === 'sign') {
      e.preventDefault();
      onPruneEmptyText(null);
      if (!activeSignature) {
        onRequestSignatureModal();
        return;
      }
      const sigW = 148;
      const sigH = Math.max(26, Math.min(90, sigW / Math.max(0.4, activeSignature.aspectRatio)));
      onAddAnnotation({
        id: `sig-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'signature',
        pageId: pageMeta.id,
        x: Math.max(4, Math.min(pageWidth - sigW, pt.x - sigW / 2)),
        y: Math.max(4, Math.min(pageHeight - sigH, pt.y - sigH / 2)),
        width: sigW,
        height: sigH,
        dataUrl: activeSignature.dataUrl,
        aspectRatio: sigW / sigH,
      });
      return;
    }

    if (activeTool === 'highlight' || activeTool === 'whiteout') {
      e.preventDefault();
      onPruneEmptyText(null);
      const toolKind = activeTool;
      const startPt = pt;
      let currentRect = { x: startPt.x, y: startPt.y, width: 2, height: 2, tool: toolKind };
      setDraftRect(currentRect);

      const onMove = (ev: PointerEvent) => {
        const cur = clientToPdfPoint(ev.clientX, ev.clientY);
        currentRect = {
          x: Math.min(startPt.x, cur.x),
          y: Math.min(startPt.y, cur.y),
          width: Math.abs(cur.x - startPt.x),
          height: Math.abs(cur.y - startPt.y),
          tool: toolKind,
        };
        setDraftRect(currentRect);
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        setDraftRect(null);

        const finalW = currentRect.width < 8 ? 140 : currentRect.width;
        const finalH = currentRect.height < 6 ? 18 : currentRect.height;
        const finalX =
          currentRect.width < 8
            ? Math.max(4, Math.min(pageWidth - finalW, startPt.x - 10))
            : currentRect.x;
        const finalY =
          currentRect.height < 6
            ? Math.max(4, Math.min(pageHeight - finalH, startPt.y - finalH / 2))
            : currentRect.y;

        if (toolKind === 'highlight') {
          onAddAnnotation({
            id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type: 'highlight',
            pageId: pageMeta.id,
            x: finalX,
            y: finalY,
            width: finalW,
            height: finalH,
            color: toolDefaults.highlightColor,
            opacity: toolDefaults.highlightOpacity,
          });
        } else {
          onAddAnnotation({
            id: `wo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type: 'whiteout',
            pageId: pageMeta.id,
            x: finalX,
            y: finalY,
            width: finalW,
            height: finalH,
            color: toolDefaults.whiteoutColor,
          });
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      return;
    }

    if (activeTool === 'draw') {
      e.preventDefault();
      onPruneEmptyText(null);
      const pts: DrawPoint[] = [pt];
      setDraftDrawPoints([...pts]);

      const onMove = (ev: PointerEvent) => {
        const nextPt = clientToPdfPoint(ev.clientX, ev.clientY);
        const last = pts[pts.length - 1];
        if (Math.hypot(nextPt.x - last.x, nextPt.y - last.y) >= 1.2) {
          pts.push(nextPt);
          setDraftDrawPoints([...pts]);
        }
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        setDraftDrawPoints(null);

        if (pts.length >= 2) {
          let minX = Infinity;
          let minY = Infinity;
          let maxX = -Infinity;
          let maxY = -Infinity;
          for (const p of pts) {
            if (p.x < minX) minX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.x > maxX) maxX = p.x;
            if (p.y > maxY) maxY = p.y;
          }
          const pad = Math.max(4, toolDefaults.drawStrokeWidth * 2);
          onAddAnnotation({
            id: `drw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type: 'draw',
            pageId: pageMeta.id,
            x: Math.max(0, minX - pad),
            y: Math.max(0, minY - pad),
            width: Math.max(12, maxX - minX + pad * 2),
            height: Math.max(12, maxY - minY + pad * 2),
            points: pts,
            color: toolDefaults.drawColor,
            strokeWidth: toolDefaults.drawStrokeWidth,
          });
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    }
  };

  const cursorClass =
    activeTool === 'text' || activeTool === 'date'
      ? 'cursor-text'
      : activeTool === 'draw' || activeTool === 'highlight' || activeTool === 'whiteout'
        ? 'cursor-crosshair'
        : activeTool === 'check' || activeTool === 'sign'
          ? 'cursor-copy'
          : 'cursor-default';

  const allowNativeForms = activeTool === 'select' || activeTool === 'text';

  return (
    <div
      ref={(el) => {
        wrapperRef.current = el;
        pageContainerRef?.(el);
      }}
      data-page-id={pageMeta.id}
      className="relative mx-auto flex flex-col items-center"
    >
      <div
        ref={overlayRef}
        onPointerDown={handlePagePointerDown}
        className={`relative bg-white pdf-page-sheet select-none ${cursorClass}`}
        style={{ width: displayWidth, height: displayHeight }}
      >
        {/* Crisp High-DPI PDF Canvas */}
        <canvas
          ref={canvasRef}
          className="block w-full h-full pointer-events-none"
        />

        {/* Layer 1: Native Interactive AcroForm Fields */}
        {formWidgets.length > 0 && (
          <div
            className={`absolute inset-0 ${allowNativeForms ? '' : 'pointer-events-none'}`}
          >
            {formWidgets.map((w) => {
              const rect = transformWidgetRectForAddedRotation(
                w,
                pageMeta.baseWidth,
                pageMeta.baseHeight,
                pageMeta.addedRotation
              );
              const val = formValues[w.fieldName];
              const left = rect.x * scale;
              const top = rect.y * scale;
              const width = rect.width * scale;
              const height = rect.height * scale;

              if (w.fieldType === 'checkbox') {
                const isChecked = val === true;
                return (
                  <button
                    key={w.id}
                    type="button"
                    aria-label={w.fieldName}
                    aria-pressed={isChecked}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onFormValueChange(w.fieldName, !isChecked);
                    }}
                    className={`absolute flex items-center justify-center rounded-[2px] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
                      isChecked
                        ? 'bg-white/95 border border-slate-500 text-slate-900'
                        : 'bg-blue-50/45 hover:bg-blue-100/60 border border-blue-400/50'
                    }`}
                    style={{ left, top, width, height }}
                  >
                    {isChecked && (
                      <svg viewBox="0 0 16 16" className="w-[82%] h-[82%]" fill="none">
                        <path
                          d="M2.5 8.5L6.5 12.5L13.5 3.5"
                          stroke="#0F172A"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </button>
                );
              }

              if (w.fieldType === 'radio') {
                const isSelected = val === w.exportValue;
                return (
                  <button
                    key={w.id}
                    type="button"
                    aria-label={`${w.fieldName} ${w.exportValue || ''}`}
                    aria-pressed={isSelected}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onFormValueChange(w.fieldName, w.exportValue || 'Yes');
                    }}
                    className="absolute flex items-center justify-center rounded-full bg-blue-50/45 hover:bg-blue-100/60 border border-blue-400/50 cursor-pointer"
                    style={{ left, top, width, height }}
                  >
                    {isSelected && (
                      <span className="w-[56%] h-[56%] rounded-full bg-slate-900 block" />
                    )}
                  </button>
                );
              }

              if (w.fieldType === 'select' && w.options) {
                return (
                  <select
                    key={w.id}
                    aria-label={w.fieldName}
                    value={typeof val === 'string' ? val : ''}
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) => onFormValueChange(w.fieldName, e.target.value)}
                    className="absolute bg-blue-50/50 focus:bg-white border border-transparent hover:border-blue-400/60 focus:border-[#1D4ED8] text-slate-900 px-1 outline-none rounded-[2px]"
                    style={{
                      left,
                      top,
                      width,
                      height,
                      fontSize: Math.max(10, (w.fontSize || 11) * scale),
                    }}
                  >
                    <option value="">Select...</option>
                    {w.options.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                );
              }

              // Text field
              const strVal = typeof val === 'string' ? val : '';
              const fontSizePx = Math.max(9, (w.fontSize || 11) * scale);
              const commonClass = `absolute px-1.5 text-slate-900 outline-none rounded-[2px] transition-colors border ${
                strVal
                  ? 'bg-white/95 border-transparent hover:border-blue-400/60 focus:border-[#1D4ED8]'
                  : 'bg-blue-50/45 hover:bg-blue-50/75 border-blue-300/55 focus:bg-white focus:border-[#1D4ED8]'
              }`;

              if (w.multiline) {
                return (
                  <textarea
                    key={w.id}
                    aria-label={w.fieldName}
                    value={strVal}
                    onPointerDown={(e) => e.stopPropagation()}
                    onFocus={() => {
                      onPruneEmptyText(null);
                      onSelectAnnotation(null);
                      onStartEditText(null);
                    }}
                    onChange={(e) => onFormValueChange(w.fieldName, e.target.value)}
                    className={`${commonClass} resize-none leading-tight py-1 select-text`}
                    style={{
                      left,
                      top,
                      width,
                      height,
                      fontSize: fontSizePx,
                      fontFamily: 'Helvetica, Arial, sans-serif',
                    }}
                  />
                );
              }

              return (
                <input
                  key={w.id}
                  type="text"
                  aria-label={w.fieldName}
                  value={strVal}
                  onPointerDown={(e) => e.stopPropagation()}
                  onFocus={() => {
                    onPruneEmptyText(null);
                    onSelectAnnotation(null);
                    onStartEditText(null);
                  }}
                  onChange={(e) => onFormValueChange(w.fieldName, e.target.value)}
                  className={`${commonClass} select-text`}
                  style={{
                    left,
                    top,
                    width,
                    height,
                    fontSize: fontSizePx,
                    fontFamily: 'Helvetica, Arial, sans-serif',
                  }}
                />
              );
            })}
          </div>
        )}

        {/* Layer 2: User Annotations */}
        <div className="absolute inset-0 pointer-events-none">
          {annotations.map((annot) => {
            const isSelected = annot.id === selectedId;
            const isEditing = annot.type === 'text' && annot.id === editingTextId;
            const left = annot.x * scale;
            const top = annot.y * scale;
            const width = annot.width * scale;
            const height = annot.height * scale;

            const isInteractive =
              activeTool === 'select' ||
              isSelected ||
              (activeTool === 'text' && annot.type === 'text');

            return (
              <div
                key={annot.id}
                onPointerDown={(e) => {
                  if (!isInteractive) return;
                  if (isEditing) {
                    e.stopPropagation();
                    return;
                  }
                  startDragAnnotation(e, annot);
                }}
                onDoubleClick={(e) => {
                  if (annot.type === 'text') {
                    e.stopPropagation();
                    onSelectAnnotation(annot.id);
                    onStartEditText(annot.id);
                  }
                }}
                className={`absolute ${isInteractive ? 'pointer-events-auto' : 'pointer-events-none'} ${
                  isSelected
                    ? 'ring-1.5 ring-[#1D4ED8] z-20'
                    : isInteractive
                      ? 'hover:ring-1 hover:ring-[#1D4ED8]/50 z-10'
                      : 'z-10'
                }`}
                style={{
                  left,
                  top,
                  width,
                  height: annot.type === 'text' ? undefined : height,
                  minHeight: annot.type === 'text' ? height : undefined,
                  cursor: isEditing ? 'text' : isInteractive ? 'move' : 'inherit',
                }}
              >
                {/* Whiteout Rectangle */}
                {annot.type === 'whiteout' && (
                  <div
                    className="w-full h-full"
                    style={{ backgroundColor: annot.color }}
                  />
                )}

                {/* Highlight Rectangle */}
                {annot.type === 'highlight' && (
                  <div
                    className="w-full h-full mix-blend-multiply"
                    style={{ backgroundColor: annot.color, opacity: annot.opacity }}
                  />
                )}

                {/* Freehand Drawing */}
                {annot.type === 'draw' && (
                  <svg
                    className="w-full h-full overflow-visible pointer-events-none"
                    viewBox={`${annot.x * scale} ${annot.y * scale} ${width} ${height}`}
                  >
                    <path
                      d={buildSvgPath(annot.points, scale)}
                      fill="none"
                      stroke={annot.color}
                      strokeWidth={annot.strokeWidth * scale}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}

                {/* Checkmark / Cross / Dot */}
                {annot.type === 'check' && (
                  <svg viewBox="0 0 24 24" className="w-full h-full block" fill="none">
                    {annot.symbol === 'check' && (
                      <path
                        d="M3.8 13L10 19.2L20.6 5.2"
                        stroke={annot.color}
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                    {annot.symbol === 'cross' && (
                      <>
                        <path
                          d="M4.8 4.8L19.2 19.2"
                          stroke={annot.color}
                          strokeWidth="3.2"
                          strokeLinecap="round"
                        />
                        <path
                          d="M19.2 4.8L4.8 19.2"
                          stroke={annot.color}
                          strokeWidth="3.2"
                          strokeLinecap="round"
                        />
                      </>
                    )}
                    {annot.symbol === 'dot' && (
                      <circle cx="12" cy="12" r="7.5" fill={annot.color} />
                    )}
                  </svg>
                )}

                {/* Signature Image */}
                {annot.type === 'signature' && (
                  <img
                    src={annot.dataUrl}
                    alt="Signature"
                    draggable={false}
                    className="w-full h-full object-contain pointer-events-none block"
                  />
                )}

                {/* Text Annotation */}
                {annot.type === 'text' && (
                  <TextAnnotationBox
                    annot={annot}
                    scale={scale}
                    isEditing={isEditing}
                    onChange={(text, newHeightPts) => {
                      onUpdateAnnotation(
                        annot.id,
                        { text, height: Math.max(annot.fontSize * 1.4, newHeightPts) },
                        false
                      );
                    }}
                    onCancelEmpty={() => {
                      if (!annot.text.trim()) {
                        onDeleteAnnotation(annot.id);
                      }
                      onStartEditText(null);
                    }}
                  />
                )}

                {/* Selected Item Floating Micro-Toolbar & Resize Handle */}
                {isSelected && (
                  <>
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.preventDefault()}
                      className="absolute -top-8 left-0 flex items-center gap-0.5 bg-slate-900 text-white rounded-md px-1 py-0.5 shadow-md z-30"
                    >
                      {annot.type === 'text' && (
                        <>
                          <button
                            type="button"
                            title="Drag to move"
                            aria-label="Drag text box"
                            onPointerDown={(e) => startDragAnnotation(e, annot)}
                            className="p-1 text-slate-300 hover:text-white cursor-move"
                          >
                            <Move className="w-3 h-3" />
                          </button>
                          {!isEditing && (
                            <button
                              type="button"
                              title="Edit text"
                              aria-label="Edit text"
                              onClick={() => onStartEditText(annot.id)}
                              className="p-1 text-slate-300 hover:text-white cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                          )}
                        </>
                      )}
                      <button
                        type="button"
                        title="Duplicate"
                        aria-label="Duplicate item"
                        onClick={() => onDuplicateAnnotation(annot.id)}
                        className="p-1 text-slate-300 hover:text-white cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        title="Delete (Del)"
                        aria-label="Delete item"
                        onClick={() => onDeleteAnnotation(annot.id)}
                        className="p-1 text-slate-300 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>

                    {annot.type !== 'draw' && (
                      <div
                        role="presentation"
                        title="Drag to resize"
                        onPointerDown={(e) =>
                          startResizeAnnotation(
                            e,
                            annot,
                            annot.type === 'signature' || annot.type === 'check'
                          )
                        }
                        className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 bg-white border-2 border-[#1D4ED8] rounded-xs cursor-nwse-resize shadow-xs z-30"
                      />
                    )}
                  </>
                )}
              </div>
            );
          })}

          {/* Live Draft Highlight / Whiteout Preview */}
          {draftRect && (
            <div
              className="absolute pointer-events-none border border-[#1D4ED8]"
              style={{
                left: draftRect.x * scale,
                top: draftRect.y * scale,
                width: Math.max(2, draftRect.width * scale),
                height: Math.max(2, draftRect.height * scale),
                backgroundColor:
                  draftRect.tool === 'highlight'
                    ? toolDefaults.highlightColor
                    : toolDefaults.whiteoutColor,
                opacity: draftRect.tool === 'highlight' ? toolDefaults.highlightOpacity : 0.95,
              }}
            />
          )}

          {/* Live Draft Ink Stroke Preview */}
          {draftDrawPoints && draftDrawPoints.length > 0 && (
            <svg className="absolute inset-0 w-full h-full pointer-events-none">
              <path
                d={buildSvgPath(draftDrawPoints, scale)}
                fill="none"
                stroke={toolDefaults.drawColor}
                strokeWidth={toolDefaults.drawStrokeWidth * scale}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </div>
      </div>

      {/* Subtle page footer index below sheet */}
      <span className="mt-2.5 text-[11px] font-mono text-slate-400 tabular-nums select-none">
        Page {pageNumber}
      </span>
    </div>
  );
};

interface TextAnnotationBoxProps {
  annot: TextAnnotation;
  scale: number;
  isEditing: boolean;
  onChange: (text: string, newHeightPts: number) => void;
  onCancelEmpty: () => void;
}

const TextAnnotationBox: React.FC<TextAnnotationBoxProps> = ({
  annot,
  scale,
  isEditing,
  onChange,
  onCancelEmpty,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!isEditing) return;
    const focusInput = () => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      const len = el.value.length;
      el.setSelectionRange(len, len);
    };
    focusInput();
    const raf = requestAnimationFrame(focusInput);
    return () => cancelAnimationFrame(raf);
  }, [isEditing]);

  const sharedStyle: React.CSSProperties = {
    fontFamily: getCssFontFamily(annot.fontFamily),
    fontSize: `${annot.fontSize * scale}px`,
    lineHeight: 1.25,
    fontWeight: annot.bold ? 700 : 400,
    fontStyle: annot.italic ? 'italic' : 'normal',
    color: annot.color,
    backgroundColor:
      annot.backgroundColor !== 'transparent'
        ? annot.backgroundColor
        : isEditing
          ? 'rgba(255, 255, 255, 0.9)'
          : 'transparent',
    padding: `${2 * scale}px`,
  };

  if (isEditing) {
    return (
      <textarea
        ref={textareaRef}
        value={annot.text}
        placeholder="Type here..."
        rows={Math.max(1, annot.text.split('\n').length)}
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          const el = e.target;
          el.style.height = 'auto';
          const nextH = el.scrollHeight / scale;
          el.style.height = `${el.scrollHeight}px`;
          onChange(el.value, nextH);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onCancelEmpty();
          }
          e.stopPropagation();
        }}
        className="w-full block resize-none overflow-hidden outline-none select-text placeholder:text-slate-400"
        style={{
          ...sharedStyle,
          minHeight: `${annot.fontSize * 1.45 * scale}px`,
        }}
      />
    );
  }

  return (
    <div
      className="w-full whitespace-pre-wrap break-words"
      style={{
        ...sharedStyle,
        minHeight: `${annot.fontSize * 1.45 * scale}px`,
      }}
    >
      {annot.text || <span className="text-slate-400 italic">Click to type</span>}
    </div>
  );
};
