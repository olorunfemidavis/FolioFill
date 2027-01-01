import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type * as pdfjsLib from 'pdfjs-dist';
import {
  MousePointer2,
  Type,
  Check,
  Calendar,
  PenLine,
  Pencil,
  Highlighter,
  Eraser,
  Undo2,
  Redo2,
  Download,
  FolderOpen,
  ZoomIn,
  ZoomOut,
  Maximize2,
  ChevronUp,
  ChevronDown,
  Loader2,
  FileUp,
  CheckCircle2,
} from 'lucide-react';
import { LandingUpload } from './components/LandingUpload';
import { PageThumbnailRail } from './components/PageThumbnailRail';
import { PdfPageCanvas } from './components/PdfPageCanvas';
import { InspectorPanel } from './components/InspectorPanel';
import { ThemeToggle } from './components/ThemeToggle';
import { SignatureModal } from './components/SignatureModal';
import {
  exportEditedPdf,
  getEffectivePageSize,
  rotateAnnotationClockwise,
  loadPdfDocument,
  ProtectedPdfError,
} from './utils/pdfEngine';
import { ACCEPTED_FILES, downloadBytes, getFileKind, isProtectedOrOldWord } from './utils/fileKind';
import { generateSamplePdf, type SamplePdfKind } from './utils/samplePdfs';
import type {
  AcroFormFieldWidget,
  EditorHistoryState,
  ExportOptions,
  PageMeta,
  PdfAnnotation,
  SavedSignature,
  ToolDefaults,
  ToolType,
} from './types/pdf';

// The Word editor is large, so it is only fetched when a Word file is opened
const loadWordEditor = () => import('./components/WordEditor');
const WordEditor = lazy(loadWordEditor);

const INITIAL_DEFAULTS: ToolDefaults = {
  fontSize: 12,
  fontFamily: 'helvetica',
  textColor: '#0F172A',
  bold: false,
  italic: false,
  textBackground: 'transparent',
  checkSymbol: 'check',
  checkColor: '#0F172A',
  drawColor: '#1E3A8A',
  drawStrokeWidth: 2,
  highlightColor: '#FEF08A',
  highlightOpacity: 0.4,
  whiteoutColor: '#FFFFFF',
  dateFormat: 'MMM D, YYYY',
};

const TOOLS: Array<{
  id: ToolType;
  label: string;
  shortcut: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'select', label: 'Select', shortcut: 'V', icon: MousePointer2 },
  { id: 'text', label: 'Text', shortcut: 'T', icon: Type },
  { id: 'check', label: 'Check', shortcut: 'C', icon: Check },
  { id: 'date', label: 'Date', shortcut: 'K', icon: Calendar },
  { id: 'sign', label: 'Sign', shortcut: 'S', icon: PenLine },
  { id: 'draw', label: 'Draw', shortcut: 'D', icon: Pencil },
  { id: 'highlight', label: 'Highlight', shortcut: 'H', icon: Highlighter },
  { id: 'whiteout', label: 'Whiteout', shortcut: 'W', icon: Eraser },
];

const QUICK_COLORS = ['#0F172A', '#1E3A8A', '#1D4ED8', '#B91C1C', '#15803D'];

export default function App() {
  // Loaded document state
  const [originalBytes, setOriginalBytes] = useState<Uint8Array | null>(null);
  const [pdfProxy, setPdfProxy] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [docName, setDocName] = useState<string>('document.pdf');
  const [pages, setPages] = useState<PageMeta[]>([]);
  const [formWidgets, setFormWidgets] = useState<AcroFormFieldWidget[]>([]);
  const [formValues, setFormValues] = useState<Record<string, string | boolean>>({});
  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);

  /** The open Word document. It has its own editor, and no PDF is open at the same time */
  const [wordDoc, setWordDoc] = useState<{ id: string; bytes: Uint8Array; name: string } | null>(null);

  // Undo / Redo history stacks
  const [undoStack, setUndoStack] = useState<EditorHistoryState[]>([]);
  const [redoStack, setRedoStack] = useState<EditorHistoryState[]>([]);

  // Active editor UI state
  const [activeTool, setActiveTool] = useState<ToolType>('text');
  const [toolDefaults, setToolDefaults] = useState<ToolDefaults>(INITIAL_DEFAULTS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [scale, setScale] = useState<number>(1.15);

  // Signatures & modal
  const [savedSignatures, setSavedSignatures] = useState<SavedSignature[]>([]);
  const [activeSignatureId, setActiveSignatureId] = useState<string | null>(null);
  const [isSignModalOpen, setIsSignModalOpen] = useState<boolean>(false);

  // Export & loading states
  const [exportOptions, setExportOptions] = useState<ExportOptions>({ flattenForms: true });
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isWindowDragging, setIsWindowDragging] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const toastTimerRef = useRef<number | null>(null);
  /** The form field being filled in, so typing in it is undone as one step */
  const lastFormFieldRef = useRef<string | null>(null);
  const hasUnsavedEditsRef = useRef<boolean>(false);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3200);
  }, []);

  // The upload screen shows loadError; the editors need a toast instead
  const isEditing = Boolean(originalBytes || wordDoc);
  const reportOpenError = useCallback(
    (message: string) => {
      setLoadError(message);
      if (isEditing) showToast(message);
    },
    [isEditing, showToast]
  );

  const closeDocument = useCallback(() => {
    hasUnsavedEditsRef.current = false;
    void pdfProxy?.loadingTask.destroy().catch(() => {});
    setOriginalBytes(null);
    setPdfProxy(null);
    setPages([]);
    setAnnotations([]);
    setFormWidgets([]);
    setFormValues({});
    setWordDoc(null);
    setLoadError(null);
  }, [pdfProxy]);

  // Compute responsive Fit-Width zoom for the loaded document
  const computeFitWidthScale = useCallback((pageList: PageMeta[]) => {
    if (pageList.length === 0) return 1.1;
    const container = scrollContainerRef.current;
    const availW = container ? container.clientWidth - 72 : Math.min(window.innerWidth - 520, 860);
    const firstSize = getEffectivePageSize(pageList[0]);
    const ideal = Math.max(0.55, Math.min(1.5, availW / firstSize.width));
    return Math.round(ideal * 20) / 20;
  }, []);

  const openPdfBytes = useCallback(
    async (bytes: Uint8Array, filename: string) => {
      setIsLoading(true);
      setLoadError(null);
      try {
        // Load first, so a file that fails to open never closes the current document
        const loaded = await loadPdfDocument(bytes);
        if (pdfProxy) {
          try {
            await pdfProxy.loadingTask.destroy();
          } catch {
            // ignore
          }
        }
        setWordDoc(null);
        setOriginalBytes(bytes);
        setPdfProxy(loaded.pdfProxy);
        setDocName(`${filename.replace(/\.pdf$/i, '')}.pdf`);
        setPages(loaded.pages);
        setFormWidgets(loaded.formWidgets);
        setFormValues(loaded.initialFormValues);
        setAnnotations([]);
        setUndoStack([]);
        setRedoStack([]);
        lastFormFieldRef.current = null;
        hasUnsavedEditsRef.current = false;
        setSelectedId(null);
        setEditingTextId(null);
        setActivePageId(loaded.pages[0]?.id ?? null);
        // Default to Text tool so user can click anywhere and type immediately (and native forms remain directly clickable!)
        setActiveTool('text');

        requestAnimationFrame(() => {
          setScale(computeFitWidthScale(loaded.pages));
          if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTop = 0;
          }
        });
      } catch (err) {
        console.error(err);
        const message =
          err instanceof ProtectedPdfError
            ? err.message
            : 'Could not read this PDF file. Please make sure it is a valid, uncorrupted PDF document.';
        reportOpenError(message);
      } finally {
        setIsLoading(false);
      }
    },
    [pdfProxy, computeFitWidthScale, reportOpenError]
  );

  // Closing the window or tab with edits that were never downloaded asks first
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (hasUnsavedEditsRef.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const confirmDiscardEdits = useCallback(
    () =>
      !hasUnsavedEditsRef.current ||
      window.confirm('You have edits that are not downloaded yet. Leave this document and lose them?'),
    []
  );

  const handleFileSelected = useCallback(
    async (file: File) => {
      const kind = getFileKind(file);
      if (!kind || kind === 'doc') {
        reportOpenError(
          kind === 'doc'
            ? 'Old Word files (.doc) are not supported. In Word, save it as .docx first.'
            : 'Please choose a PDF (.pdf) or Word (.docx) file.'
        );
        return;
      }
      if (!confirmDiscardEdits()) return;
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (kind === 'pdf') {
        await openPdfBytes(bytes, file.name);
        return;
      }
      if (isProtectedOrOldWord(bytes)) {
        reportOpenError(
          'This Word file has a password or is in the old .doc format. In Word, remove the password or save it as .docx first.'
        );
        return;
      }
      // Check the file and load the editor first, so a failure never closes the current document
      setIsLoading(true);
      setLoadError(null);
      try {
        const [{ canOpenDocx }] = await Promise.all([import('./utils/docxCheck'), loadWordEditor()]);
        if (!canOpenDocx(bytes)) {
          reportOpenError('Could not read this Word file. It may be damaged, or it may not be a real .docx document.');
          return;
        }
        closeDocument();
        setWordDoc({ id: crypto.randomUUID(), bytes, name: file.name.replace(/\.docx$/i, '') });
      } catch (err) {
        console.error(err);
        reportOpenError('Could not load the Word editor. Check your connection, then reload the page and try again.');
      } finally {
        setIsLoading(false);
      }
    },
    [openPdfBytes, confirmDiscardEdits, reportOpenError, closeDocument]
  );

  // Opens the file when the installed app is started from a file ("Open with FolioFill")
  const openLaunchedFileRef = useRef(handleFileSelected);
  openLaunchedFileRef.current = handleFileSelected;
  useEffect(() => {
    window.launchQueue?.setConsumer(async ({ files }) => {
      if (!files?.length) return;
      try {
        await openLaunchedFileRef.current(await files[0].getFile());
      } catch (err) {
        console.error(err);
        setLoadError('Could not open that file. Please choose it here instead.');
      }
    });
  }, []);

  const handleOpenSample = useCallback(
    async (kind: SamplePdfKind) => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const sample = await generateSamplePdf(kind);
        await openPdfBytes(sample.bytes, sample.name);
      } catch (err) {
        console.error(err);
        setLoadError('Failed to generate sample PDF.');
        setIsLoading(false);
      }
    },
    [openPdfBytes]
  );

  // History helpers
  const pushHistory = useCallback(() => {
    lastFormFieldRef.current = null;
    hasUnsavedEditsRef.current = true;
    setUndoStack((prev) => [
      ...prev.slice(-39),
      {
        annotations: annotations.map((a) => ({ ...a })),
        formValues: { ...formValues },
        pages: pages.map((p) => ({ ...p })),
      },
    ]);
    setRedoStack([]);
  }, [annotations, formValues, pages]);

  const handleUndo = useCallback(() => {
    lastFormFieldRef.current = null;
    hasUnsavedEditsRef.current = true;
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [
        ...r,
        {
          annotations: annotations.map((a) => ({ ...a })),
          formValues: { ...formValues },
          pages: pages.map((p) => ({ ...p })),
        },
      ]);
      setAnnotations(last.annotations);
      setFormValues(last.formValues);
      setPages(last.pages);
      setSelectedId(null);
      setEditingTextId(null);
      return prev.slice(0, -1);
    });
  }, [annotations, formValues, pages]);

  const handleRedo = useCallback(() => {
    lastFormFieldRef.current = null;
    hasUnsavedEditsRef.current = true;
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setUndoStack((u) => [
        ...u,
        {
          annotations: annotations.map((a) => ({ ...a })),
          formValues: { ...formValues },
          pages: pages.map((p) => ({ ...p })),
        },
      ]);
      setAnnotations(next.annotations);
      setFormValues(next.formValues);
      setPages(next.pages);
      setSelectedId(null);
      setEditingTextId(null);
      return prev.slice(0, -1);
    });
  }, [annotations, formValues, pages]);

  // Annotation mutations
  const handleAddAnnotation = useCallback(
    (annot: PdfAnnotation, autoEdit = false) => {
      pushHistory();
      setAnnotations((prev) => [...prev, annot]);
      setSelectedId(annot.id);
      if (autoEdit && annot.type === 'text') {
        setEditingTextId(annot.id);
      } else {
        setEditingTextId(null);
      }
      // After stamping a signature or date or highlight/whiteout, keep tool active for rapid multi-fill,
      // except signatures where users usually want to immediately position/resize the stamped signature.
      if (annot.type === 'signature') {
        setActiveTool('select');
      }
    },
    [pushHistory]
  );

  const handleUpdateAnnotation = useCallback(
    (id: string, patch: Partial<PdfAnnotation>, commitHistory = true) => {
      if (commitHistory) pushHistory();
      hasUnsavedEditsRef.current = true;
      setAnnotations((prev) =>
        prev.map((a) => (a.id === id ? ({ ...a, ...patch } as PdfAnnotation) : a))
      );
    },
    [pushHistory]
  );

  const handleDeleteAnnotation = useCallback(
    (id: string) => {
      pushHistory();
      setAnnotations((prev) => prev.filter((a) => a.id !== id));
      setSelectedId((cur) => (cur === id ? null : cur));
      setEditingTextId((cur) => (cur === id ? null : cur));
    },
    [pushHistory]
  );

  const handlePruneEmptyText = useCallback((exceptId: string | null = null) => {
    setAnnotations((prev) => {
      const hasEmpty = prev.some(
        (a) => a.type === 'text' && a.id !== exceptId && a.text.trim().length === 0
      );
      if (!hasEmpty) return prev;
      return prev.filter(
        (a) => !(a.type === 'text' && a.id !== exceptId && a.text.trim().length === 0)
      );
    });
  }, []);

  const handleDuplicateAnnotation = useCallback(
    (id: string) => {
      const target = annotations.find((a) => a.id === id);
      if (!target) return;
      pushHistory();
      const offset = 14;
      const copy: PdfAnnotation =
        target.type === 'draw'
          ? {
              ...target,
              id: `dup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              x: target.x + offset,
              y: target.y + offset,
              points: target.points.map((p) => ({ x: p.x + offset, y: p.y + offset })),
            }
          : {
              ...target,
              id: `dup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              x: target.x + offset,
              y: target.y + offset,
            };
      setAnnotations((prev) => [...prev, copy]);
      setSelectedId(copy.id);
      setEditingTextId(null);
    },
    [annotations, pushHistory]
  );

  const handleFormValueChange = useCallback((fieldName: string, value: string | boolean) => {
    if (typeof value === 'boolean' || lastFormFieldRef.current !== fieldName) pushHistory();
    lastFormFieldRef.current = fieldName;
    setFormValues((prev) => ({ ...prev, [fieldName]: value }));
  }, [pushHistory]);

  // Page management
  const handleRotatePage = useCallback(
    (pageId: string) => {
      const page = pages.find((p) => p.id === pageId);
      if (!page) return;
      pushHistory();
      const size = getEffectivePageSize(page);
      setAnnotations((prev) =>
        prev.map((a) => (a.pageId === pageId ? rotateAnnotationClockwise(a, size) : a))
      );
      setPages((prev) =>
        prev.map((p) =>
          p.id === pageId ? { ...p, addedRotation: (p.addedRotation + 90) % 360 } : p
        )
      );
    },
    [pages, pushHistory]
  );

  const handleDeletePage = useCallback(
    (pageId: string) => {
      if (pages.length <= 1) return;
      pushHistory();
      setPages((prev) => prev.filter((p) => p.id !== pageId));
      setAnnotations((prev) => prev.filter((a) => a.pageId !== pageId));
      if (activePageId === pageId) {
        const remaining = pages.filter((p) => p.id !== pageId);
        setActivePageId(remaining[0]?.id ?? null);
      }
    },
    [pages, activePageId, pushHistory]
  );

  const handleAddBlankPage = useCallback(() => {
    pushHistory();
    const refPage = pages[pages.length - 1];
    const newPage: PageMeta = {
      id: `page-blank-${Date.now()}`,
      sourcePageIndex: null,
      baseWidth: refPage ? refPage.baseWidth : 612,
      baseHeight: refPage ? refPage.baseHeight : 792,
      addedRotation: 0,
    };
    setPages((prev) => [...prev, newPage]);
    setActivePageId(newPage.id);
    requestAnimationFrame(() => {
      pageRefs.current.get(newPage.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [pages, pushHistory]);

  const scrollToPage = useCallback((pageId: string) => {
    setActivePageId(pageId);
    pageRefs.current.get(pageId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  // Scroll-spy for current active page
  const handleDeskScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container || pages.length === 0) return;
    const containerRect = container.getBoundingClientRect();
    const midY = containerRect.top + containerRect.height * 0.35;

    let closestId = pages[0].id;
    let closestDist = Infinity;

    for (const p of pages) {
      const el = pageRefs.current.get(p.id);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      const center = (r.top + r.bottom) / 2;
      const dist = Math.abs(center - midY);
      if (dist < closestDist) {
        closestDist = dist;
        closestId = p.id;
      }
    }
    setActivePageId(closestId);
  }, [pages]);

  // Download edited PDF
  const handleDownloadPdf = useCallback(async () => {
    if (!originalBytes || isExporting) return;
    setIsExporting(true);
    handlePruneEmptyText(null);
    setEditingTextId(null);
    setSelectedId(null);

    try {
      const outBytes = await exportEditedPdf(
        originalBytes,
        pages,
        annotations,
        formValues,
        formWidgets,
        exportOptions
      );

      const cleanBase = docName.trim().replace(/\.pdf$/i, '') || 'document';
      const downloadFilename = `${cleanBase}-filled.pdf`;

      downloadBytes(outBytes.buffer as ArrayBuffer, downloadFilename, 'application/pdf');

      hasUnsavedEditsRef.current = false;
      showToast(`Downloaded ${downloadFilename}`);
    } catch (err) {
      console.error(err);
      showToast('Export failed. Please try again.');
    } finally {
      setIsExporting(false);
    }
  }, [
    originalBytes,
    isExporting,
    pages,
    annotations,
    formValues,
    formWidgets,
    exportOptions,
    docName,
    showToast,
  ]);

  // Global keyboard shortcuts inside editor
  useEffect(() => {
    if (!originalBytes) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (isTyping && editingTextId) return;
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        if (isTyping) return;
        e.preventDefault();
        handleRedo();
        return;
      }

      if (isTyping || isSignModalOpen) return;

      const key = e.key.toLowerCase();
      if (key === 'v') setActiveTool('select');
      else if (key === 't') setActiveTool('text');
      else if (key === 'c') setActiveTool('check');
      else if (key === 'k') setActiveTool('date');
      else if (key === 's') {
        setActiveTool('sign');
        if (savedSignatures.length === 0) setIsSignModalOpen(true);
      } else if (key === 'd') setActiveTool('draw');
      else if (key === 'h') setActiveTool('highlight');
      else if (key === 'w') setActiveTool('whiteout');
      else if (key === 'escape') {
        handlePruneEmptyText(null);
        setSelectedId(null);
        setEditingTextId(null);
        setActiveTool('select');
      } else if (e.key === 'Enter' && selectedId) {
        const selected = annotations.find((a) => a.id === selectedId);
        if (selected?.type === 'text') {
          e.preventDefault();
          setEditingTextId(selected.id);
        }
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault();
        handleDeleteAnnotation(selectedId);
      } else if (
        selectedId &&
        (e.key === 'ArrowUp' ||
          e.key === 'ArrowDown' ||
          e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight')
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const selected = annotations.find((a) => a.id === selectedId);
        if (!selected) return;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        if (selected.type === 'draw') {
          handleUpdateAnnotation(
            selectedId,
            {
              x: Math.max(0, selected.x + dx),
              y: Math.max(0, selected.y + dy),
              points: selected.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
            },
            true
          );
        } else {
          handleUpdateAnnotation(
            selectedId,
            {
              x: Math.max(0, selected.x + dx),
              y: Math.max(0, selected.y + dy),
            },
            true
          );
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    originalBytes,
    editingTextId,
    isSignModalOpen,
    selectedId,
    annotations,
    savedSignatures.length,
    handleUndo,
    handleRedo,
    handleDeleteAnnotation,
    handleUpdateAnnotation,
  ]);

  // Derived data
  const selectedAnnotation = useMemo(
    () => annotations.find((a) => a.id === selectedId) ?? null,
    [annotations, selectedId]
  );

  const activeSignature = useMemo(
    () => savedSignatures.find((s) => s.id === activeSignatureId) ?? savedSignatures[0] ?? null,
    [savedSignatures, activeSignatureId]
  );

  const annotationCountByPage = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const a of annotations) {
      counts[a.pageId] = (counts[a.pageId] || 0) + 1;
    }
    return counts;
  }, [annotations]);

  const uniqueFormFieldNames = useMemo(
    () => Array.from(new Set(formWidgets.map((w) => w.fieldName))),
    [formWidgets]
  );

  const filledFormCount = useMemo(() => {
    let count = 0;
    for (const name of uniqueFormFieldNames) {
      const v = formValues[name];
      if (v === true || (typeof v === 'string' && v.trim().length > 0)) {
        count++;
      }
    }
    return count;
  }, [uniqueFormFieldNames, formValues]);

  const activePageIndex = useMemo(() => {
    const idx = pages.findIndex((p) => p.id === activePageId);
    return idx >= 0 ? idx : 0;
  }, [pages, activePageId]);

  const handleToolSelect = (tool: ToolType) => {
    handlePruneEmptyText(null);
    setActiveTool(tool);
    setEditingTextId(null);
    if (tool !== 'select') {
      setSelectedId(null);
    }
    if (tool === 'sign' && savedSignatures.length === 0) {
      setIsSignModalOpen(true);
    }
  };

  const fileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept={ACCEPTED_FILES}
      className="hidden"
      onChange={(e) => {
        const f = e.target.files?.[0];
        if (f) handleFileSelected(f);
        e.target.value = '';
      }}
    />
  );

  const toast = toastMessage && (
    <div
      role="status"
      className="fixed bottom-16 right-6 z-40 flex items-center gap-2 bg-ink text-white text-xs font-medium px-3.5 py-2.5 rounded-lg shadow-lg"
    >
      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
      <span>{toastMessage}</span>
    </div>
  );

  if (wordDoc) {
    return (
      <div
        className="h-screen w-screen overflow-hidden flex flex-col bg-app text-slate-900"
        // Files dropped here open, except pictures, which the Word editor inserts
        onDropCapture={(e) => {
          const file = e.dataTransfer.files?.[0];
          if (!file || file.type.startsWith('image/')) return;
          e.preventDefault();
          e.stopPropagation();
          handleFileSelected(file);
        }}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) e.preventDefault();
        }}
      >
        {fileInput}
        <Suspense
          fallback={
            <p role="status" className="m-auto flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" /> Opening your Word document...
            </p>
          }
        >
          <WordEditor
            // A new editor for each file, so the last document can never be saved under this name
            key={wordDoc.id}
            bytes={wordDoc.bytes}
            name={wordDoc.name}
            onRename={(name) => setWordDoc((d) => d && { ...d, name })}
            onClose={() => {
              if (confirmDiscardEdits()) closeDocument();
            }}
            onOpenFile={() => fileInputRef.current?.click()}
            onEdited={() => {
              hasUnsavedEditsRef.current = true;
            }}
            onDownloaded={(filename) => {
              hasUnsavedEditsRef.current = false;
              showToast(`Downloaded ${filename}`);
            }}
            onError={showToast}
          />
        </Suspense>
        {toast}
      </div>
    );
  }

  // Show Landing View when no document is loaded
  if (!originalBytes) {
    return (
      <LandingUpload
        onFileSelected={handleFileSelected}
        onOpenSample={handleOpenSample}
        isLoading={isLoading}
        errorMessage={loadError}
      />
    );
  }

  return (
    <div
      className="h-screen w-screen overflow-hidden flex flex-col bg-app text-slate-900"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setIsWindowDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsWindowDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsWindowDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) handleFileSelected(file);
      }}
    >
      {fileInput}

      {/* Top Editor Header */}
      <header className="shrink-0 bg-surface border-b border-slate-200/90 px-3 sm:px-4 py-2 xl:py-0 xl:h-14 flex flex-wrap xl:flex-nowrap items-center justify-between gap-x-2 sm:gap-x-3 gap-y-2 z-30">
        {/* Left: Brand & Editable Document Name */}
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (confirmDiscardEdits()) closeDocument();
            }}
            className="text-base font-bold tracking-tight text-slate-900 hover:text-brand transition-colors cursor-pointer whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
            title="Return to upload screen"
          >
            FolioFill
          </button>

          <span className="text-slate-300 select-none hidden sm:inline" aria-hidden="true">
            /
          </span>

          <div className="hidden sm:flex items-center min-w-0 max-w-[200px] lg:max-w-[240px]">
            <input
              type="text"
              aria-label="Document filename"
              value={docName.replace(/\.pdf$/i, '')}
              onChange={(e) => setDocName(`${e.target.value}.pdf`)}
              className="w-full text-xs font-medium text-slate-700 bg-transparent hover:bg-slate-100 focus:bg-slate-100 px-2 py-1 rounded outline-none truncate"
            />
            <span className="text-xs text-slate-400 shrink-0">.pdf</span>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Open another file"
            aria-label="Open another file"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <FolderOpen className="w-4 h-4" />
          </button>
        </div>

        {/* Center: Live Editing Tool Strip. It gets its own row below xl, so every tool stays visible */}
        <nav
          aria-label="PDF editing tools"
          className="order-last xl:order-none w-full xl:w-auto flex items-center gap-0.5 p-1 bg-slate-100/90 rounded-lg overflow-x-auto max-w-full"
        >
          {TOOLS.map(({ id, label, shortcut, icon: Icon }) => {
            const isActive = activeTool === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleToolSelect(id)}
                title={`${label} (${shortcut})`}
                aria-pressed={isActive}
                className={`flex flex-1 xl:flex-none flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 px-0.5 sm:px-2.5 py-1.5 rounded-md text-[10px] sm:text-xs font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-raised text-brand shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-surface/60'
                }`}
              >
                <Icon className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Undo / Redo & Primary Download CTA */}
        <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
          <div className="flex items-center gap-0.5 sm:mr-1">
            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className="p-2 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={redoStack.length === 0}
              onClick={handleRedo}
              title="Redo (Ctrl+Shift+Z)"
              aria-label="Redo"
              className="p-2 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </div>
          <ThemeToggle />

          <button
            type="button"
            disabled={isExporting}
            onClick={handleDownloadPdf}
            aria-label="Download PDF"
            className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] active:scale-[0.99] text-white text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-70"
          >
            {isExporting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>
              {isExporting ? 'Saving...' : 'Download'}
              {!isExporting && <span className="hidden sm:inline"> PDF</span>}
            </span>
          </button>
        </div>
      </header>

      {/* Compact Responsive Sub-toolbar for Screens < xl (where right Inspector is hidden) */}
      <div className="xl:hidden shrink-0 bg-surface border-b border-slate-200/80 px-3 py-1.5 flex items-center justify-between gap-3 overflow-x-auto text-xs">
        <div className="flex items-center gap-2.5 shrink-0">
          {(activeTool === 'text' || activeTool === 'date' || selectedAnnotation?.type === 'text') && (
            <>
              <select
                aria-label="Font size"
                value={
                  selectedAnnotation?.type === 'text'
                    ? selectedAnnotation.fontSize
                    : toolDefaults.fontSize
                }
                onChange={(e) => {
                  const sz = Number(e.target.value);
                  if (selectedAnnotation?.type === 'text') {
                    handleUpdateAnnotation(selectedAnnotation.id, { fontSize: sz });
                  }
                  setToolDefaults((d) => ({ ...d, fontSize: sz }));
                }}
                className="px-2 py-1 rounded border border-slate-200 font-mono tabular-nums bg-surface"
              >
                {[9, 10, 11, 12, 14, 16, 18, 22, 28].map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}pt
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5">
                {QUICK_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Color ${hex}`}
                    onClick={() => {
                      if (selectedAnnotation?.type === 'text') {
                        handleUpdateAnnotation(selectedAnnotation.id, { color: hex });
                      }
                      setToolDefaults((d) => ({ ...d, textColor: hex }));
                    }}
                    className={`w-5 h-5 rounded-full cursor-pointer ${
                      (selectedAnnotation?.type === 'text'
                        ? selectedAnnotation.color
                        : toolDefaults.textColor) === hex
                        ? 'ring-2 ring-offset-1 ring-brand'
                        : ''
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </>
          )}

          {activeTool === 'sign' && (
            <button
              type="button"
              onClick={() => setIsSignModalOpen(true)}
              className="px-2.5 py-1 rounded border border-brand text-brand font-medium cursor-pointer whitespace-nowrap"
            >
              {savedSignatures.length > 0 ? 'New Signature' : 'Create Signature'}
            </button>
          )}

          {activeTool === 'check' && (
            <div className="flex items-center gap-1">
              {(['check', 'cross', 'dot'] as const).map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => setToolDefaults((d) => ({ ...d, checkSymbol: sym }))}
                  className={`px-2 py-1 rounded border capitalize cursor-pointer ${
                    toolDefaults.checkSymbol === sym
                      ? 'border-brand bg-blue-50 text-brand font-medium'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  {sym}
                </button>
              ))}
            </div>
          )}

          {(activeTool === 'draw' || activeTool === 'highlight' || activeTool === 'whiteout') && (
            <span className="text-slate-500 whitespace-nowrap">
              {activeTool === 'draw'
                ? 'Drag anywhere on a page to draw freehand'
                : activeTool === 'highlight'
                  ? 'Drag over text to highlight'
                  : 'Covers text but does not delete it'}
            </span>
          )}

          {activeTool === 'select' && !selectedAnnotation && (
            <span className="text-slate-500 whitespace-nowrap">
              Click form fields to fill, or choose a tool above
            </span>
          )}
        </div>

        <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
          {annotations.length} {annotations.length === 1 ? 'edit' : 'edits'}
        </span>
      </div>

      {/* Main 3-Column Studio Body */}
      <div className="flex-1 min-h-0 flex relative">
        {/* Left Page Thumbnail Sidebar */}
        <PageThumbnailRail
          pdfProxy={pdfProxy}
          pages={pages}
          activePageId={activePageId}
          annotationCountByPage={annotationCountByPage}
          formFieldCount={uniqueFormFieldNames.length}
          onSelectPage={scrollToPage}
          onRotatePage={handleRotatePage}
          onDeletePage={handleDeletePage}
          onAddBlankPage={handleAddBlankPage}
        />

        {/* Center Drafting Desk Viewport */}
        <main
          ref={scrollContainerRef}
          onScroll={handleDeskScroll}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              handlePruneEmptyText(null);
              setSelectedId(null);
              setEditingTextId(null);
            }
          }}
          className="flex-1 min-w-0 overflow-auto desk-surface relative px-4 sm:px-8 pt-7 pb-24"
        >
          <div className="flex flex-col items-center gap-7 min-w-max mx-auto">
            {pages.map((pageMeta, idx) => (
              <PdfPageCanvas
                key={pageMeta.id}
                pdfProxy={pdfProxy}
                pageMeta={pageMeta}
                pageNumber={idx + 1}
                scale={scale}
                activeTool={activeTool}
                toolDefaults={toolDefaults}
                activeSignature={activeSignature}
                annotations={annotations.filter((a) => a.pageId === pageMeta.id)}
                formWidgets={formWidgets.filter((w) => w.pageId === pageMeta.id)}
                formValues={formValues}
                selectedId={selectedId}
                editingTextId={editingTextId}
                onSelectAnnotation={setSelectedId}
                onStartEditText={setEditingTextId}
                onAddAnnotation={handleAddAnnotation}
                onUpdateAnnotation={handleUpdateAnnotation}
                onDeleteAnnotation={handleDeleteAnnotation}
                onDuplicateAnnotation={handleDuplicateAnnotation}
                onPruneEmptyText={handlePruneEmptyText}
                onFormValueChange={handleFormValueChange}
                onRequestSignatureModal={() => setIsSignModalOpen(true)}
                onCommitHistorySnapshot={pushHistory}
                pageContainerRef={(el) => {
                  if (el) pageRefs.current.set(pageMeta.id, el);
                  else pageRefs.current.delete(pageMeta.id);
                }}
              />
            ))}
          </div>

          {/* Floating Bottom Zoom & Page Stepper Control Bar */}
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 lg:left-[calc(50%+102px)] xl:left-[calc(50%-32px)] z-20 flex items-center gap-1 bg-surface/95 backdrop-blur-xs border border-slate-200/90 rounded-lg px-2 py-1.5 shadow-md text-xs text-slate-700 select-none">
            <button
              type="button"
              disabled={activePageIndex <= 0}
              onClick={() => pages[activePageIndex - 1] && scrollToPage(pages[activePageIndex - 1].id)}
              aria-label="Previous page"
              className="p-1 rounded hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono tabular-nums px-1.5 text-[11px] text-slate-600 whitespace-nowrap">
              {activePageIndex + 1} / {pages.length}
            </span>
            <button
              type="button"
              disabled={activePageIndex >= pages.length - 1}
              onClick={() => pages[activePageIndex + 1] && scrollToPage(pages[activePageIndex + 1].id)}
              aria-label="Next page"
              className="p-1 rounded hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            <span className="h-4 w-px bg-slate-200 mx-1" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setScale((s) => Math.max(0.5, Math.round((s - 0.15) * 20) / 20))}
              aria-label="Zoom out"
              className="p-1 rounded hover:bg-slate-100 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono tabular-nums w-11 text-center text-[11px]">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(2.25, Math.round((s + 0.15) * 20) / 20))}
              aria-label="Zoom in"
              className="p-1 rounded hover:bg-slate-100 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Fit page width"
              aria-label="Fit page width"
              onClick={() => setScale(computeFitWidthScale(pages))}
              className="p-1 rounded hover:bg-slate-100 cursor-pointer ml-0.5"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </main>

        {/* Right Contextual Inspector Panel */}
        <InspectorPanel
          activeTool={activeTool}
          selectedAnnotation={selectedAnnotation}
          toolDefaults={toolDefaults}
          savedSignatures={savedSignatures}
          activeSignatureId={activeSignature?.id ?? null}
          exportOptions={exportOptions}
          totalPages={pages.length}
          totalEdits={annotations.length}
          filledFormCount={filledFormCount}
          totalFormCount={uniqueFormFieldNames.length}
          onChangeDefaults={(patch) => setToolDefaults((d) => ({ ...d, ...patch }))}
          onUpdateSelected={(patch) => {
            if (selectedId) handleUpdateAnnotation(selectedId, patch, true);
          }}
          onDeleteSelected={() => {
            if (selectedId) handleDeleteAnnotation(selectedId);
          }}
          onDuplicateSelected={() => {
            if (selectedId) handleDuplicateAnnotation(selectedId);
          }}
          onSelectSignature={(id) => {
            setActiveSignatureId(id);
            setActiveTool('sign');
          }}
          onDeleteSignature={(id) => {
            setSavedSignatures((prev) => prev.filter((s) => s.id !== id));
            if (activeSignatureId === id) setActiveSignatureId(null);
          }}
          onOpenSignatureModal={() => setIsSignModalOpen(true)}
          onChangeExportOptions={(patch) => setExportOptions((o) => ({ ...o, ...patch }))}
          onClearAllEdits={() => {
            pushHistory();
            setAnnotations([]);
            setSelectedId(null);
            setEditingTextId(null);
            showToast('Cleared all annotations');
          }}
        />
      </div>

      {/* Signature Creator Modal */}
      <SignatureModal
        isOpen={isSignModalOpen}
        onClose={() => setIsSignModalOpen(false)}
        onSave={(sig) => {
          setSavedSignatures((prev) => [sig, ...prev]);
          setActiveSignatureId(sig.id);
          setActiveTool('sign');
          showToast('Signature ready. Click anywhere on the PDF to place it');
        }}
      />

      {/* Drag-and-Drop Overlay for Opening a New File While Editing */}
      {isWindowDragging && (
        <div className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-[1px] flex items-center justify-center p-6 pointer-events-none">
          <div className="bg-surface rounded-xl border-2 border-dashed border-brand px-10 py-8 shadow-xl flex flex-col items-center text-center">
            <FileUp className="w-8 h-8 text-brand mb-3" />
            <p className="text-base font-semibold text-slate-900">Drop a PDF or Word file to open</p>
            <p className="text-xs text-slate-500 mt-1">
              Replaces the current document locally in your browser
            </p>
          </div>
        </div>
      )}

      {toast}
    </div>
  );
}
