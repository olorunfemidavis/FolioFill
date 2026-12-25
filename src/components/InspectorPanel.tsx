import React, { useState } from 'react';
import {
  Bold,
  Italic,
  Plus,
  Trash2,
  Copy,
  Check,
  X as XIcon,
  Circle,
  PenLine,
} from 'lucide-react';
import type {
  CheckSymbol,
  ExportOptions,
  PdfAnnotation,
  PdfFontFamily,
  SavedSignature,
  ToolDefaults,
  ToolType,
} from '../types/pdf';

interface InspectorPanelProps {
  activeTool: ToolType;
  selectedAnnotation: PdfAnnotation | null;
  toolDefaults: ToolDefaults;
  savedSignatures: SavedSignature[];
  activeSignatureId: string | null;
  exportOptions: ExportOptions;
  totalPages: number;
  totalEdits: number;
  filledFormCount: number;
  totalFormCount: number;
  onChangeDefaults: (patch: Partial<ToolDefaults>) => void;
  onUpdateSelected: (patch: Partial<PdfAnnotation>) => void;
  onDeleteSelected: () => void;
  onDuplicateSelected: () => void;
  onSelectSignature: (id: string) => void;
  onDeleteSignature: (id: string) => void;
  onOpenSignatureModal: () => void;
  onChangeExportOptions: (patch: Partial<ExportOptions>) => void;
  onClearAllEdits: () => void;
}

const TEXT_COLORS = [
  { label: 'Carbon Black', value: '#0F172A' },
  { label: 'Ink Navy', value: '#1E3A8A' },
  { label: 'Cobalt Blue', value: '#1D4ED8' },
  { label: 'Crimson Red', value: '#B91C1C' },
  { label: 'Forest Green', value: '#15803D' },
  { label: 'Slate Gray', value: '#475569' },
];

const HIGHLIGHT_COLORS = [
  { label: 'Canary Yellow', value: '#FEF08A' },
  { label: 'Mint Green', value: '#BBF7D0' },
  { label: 'Sky Blue', value: '#BAE6FD' },
  { label: 'Rose Pink', value: '#FBCFE8' },
];

const WHITEOUT_COLORS = [
  { label: 'Pure White', value: '#FFFFFF' },
  { label: 'Warm Paper', value: '#FAF9F6' },
  { label: 'Black', value: '#0F172A' },
];

const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 22, 26, 32, 40];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  activeTool,
  selectedAnnotation,
  toolDefaults,
  savedSignatures,
  activeSignatureId,
  exportOptions,
  totalPages,
  totalEdits,
  filledFormCount,
  totalFormCount,
  onChangeDefaults,
  onUpdateSelected,
  onDeleteSelected,
  onDuplicateSelected,
  onSelectSignature,
  onDeleteSignature,
  onOpenSignatureModal,
  onChangeExportOptions,
  onClearAllEdits,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);

  const showTextControls =
    selectedAnnotation?.type === 'text' ||
    (!selectedAnnotation && (activeTool === 'text' || activeTool === 'date'));

  const showCheckControls =
    selectedAnnotation?.type === 'check' || (!selectedAnnotation && activeTool === 'check');

  const showDrawControls =
    selectedAnnotation?.type === 'draw' || (!selectedAnnotation && activeTool === 'draw');

  const showHighlightControls =
    selectedAnnotation?.type === 'highlight' ||
    (!selectedAnnotation && activeTool === 'highlight');

  const showWhiteoutControls =
    selectedAnnotation?.type === 'whiteout' || (!selectedAnnotation && activeTool === 'whiteout');

  const showSignatureControls =
    selectedAnnotation?.type === 'signature' || (!selectedAnnotation && activeTool === 'sign');

  // Effective text properties
  const effFontFamily: PdfFontFamily =
    selectedAnnotation?.type === 'text' ? selectedAnnotation.fontFamily : toolDefaults.fontFamily;
  const effFontSize =
    selectedAnnotation?.type === 'text' ? selectedAnnotation.fontSize : toolDefaults.fontSize;
  const effTextColor =
    selectedAnnotation?.type === 'text' ? selectedAnnotation.color : toolDefaults.textColor;
  const effBold = selectedAnnotation?.type === 'text' ? selectedAnnotation.bold : toolDefaults.bold;
  const effItalic =
    selectedAnnotation?.type === 'text' ? selectedAnnotation.italic : toolDefaults.italic;
  const effTextBg =
    selectedAnnotation?.type === 'text'
      ? selectedAnnotation.backgroundColor
      : toolDefaults.textBackground;

  const setTextProp = (patch: Partial<{
    fontFamily: PdfFontFamily;
    fontSize: number;
    color: string;
    bold: boolean;
    italic: boolean;
    backgroundColor: 'transparent' | '#FFFFFF';
  }>) => {
    if (selectedAnnotation?.type === 'text') {
      onUpdateSelected(patch);
    }
    const defPatch: Partial<ToolDefaults> = {};
    if (patch.fontFamily !== undefined) defPatch.fontFamily = patch.fontFamily;
    if (patch.fontSize !== undefined) defPatch.fontSize = patch.fontSize;
    if (patch.color !== undefined) defPatch.textColor = patch.color;
    if (patch.bold !== undefined) defPatch.bold = patch.bold;
    if (patch.italic !== undefined) defPatch.italic = patch.italic;
    if (patch.backgroundColor !== undefined) defPatch.textBackground = patch.backgroundColor;
    onChangeDefaults(defPatch);
  };

  const panelTitle = selectedAnnotation
    ? {
        text: 'Text Properties',
        check: 'Stamp Properties',
        signature: 'Signature Properties',
        draw: 'Ink Stroke',
        highlight: 'Highlight Style',
        whiteout: 'Whiteout / Cover',
      }[selectedAnnotation.type]
    : {
        select: 'Document Inspector',
        text: 'Text Tool',
        date: 'Date Stamp',
        check: 'Checkmark Stamp',
        sign: 'Signatures',
        draw: 'Freehand Pen',
        highlight: 'Highlighter',
        whiteout: 'Whiteout / Cover',
      }[activeTool];

  return (
    <aside
      aria-label="Properties inspector"
      className="hidden xl:flex w-[268px] shrink-0 bg-surface border-l border-slate-200/90 flex-col h-full overflow-y-auto"
    >
      <div className="px-4 py-3 border-b border-slate-200/80 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-800">{panelTitle}</span>
        {selectedAnnotation && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              title="Duplicate"
              aria-label="Duplicate selected item"
              onClick={onDuplicateSelected}
              className="p-1.5 rounded hover:bg-slate-100 text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Delete"
              aria-label="Delete selected item"
              onClick={onDeleteSelected}
              className="p-1.5 rounded hover:bg-red-50 text-slate-500 hover:text-red-600 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      <div className="p-4 space-y-5 flex-1">
        {/* TEXT & DATE CONTROLS */}
        {showTextControls && (
          <div className="space-y-4">
            {activeTool === 'date' && !selectedAnnotation && (
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Date Format
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['MMM D, YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'DD/MM/YYYY'] as const).map(
                    (fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => onChangeDefaults({ dateFormat: fmt })}
                        className={`px-2 py-1.5 text-xs font-mono rounded-md border text-center cursor-pointer transition-colors ${
                          toolDefaults.dateFormat === fmt
                            ? 'border-brand bg-blue-50 text-brand font-medium'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {fmt}
                      </button>
                    )
                  )}
                </div>
              </div>
            )}

            <div>
              <label htmlFor="font-family-select" className="block text-xs font-medium text-slate-600 mb-1.5">
                Font Family
              </label>
              <select
                id="font-family-select"
                value={effFontFamily}
                onChange={(e) => setTextProp({ fontFamily: e.target.value as PdfFontFamily })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-surface text-slate-800 focus:border-brand outline-none"
              >
                <option value="helvetica">Helvetica (Clean Sans)</option>
                <option value="times">Times Roman (Editorial Serif)</option>
                <option value="courier">Courier (Typewriter Mono)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="font-size-select" className="block text-xs font-medium text-slate-600 mb-1.5">
                  Size (pt)
                </label>
                <select
                  id="font-size-select"
                  value={effFontSize}
                  onChange={(e) => setTextProp({ fontSize: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 bg-surface text-slate-800 focus:border-brand outline-none"
                >
                  {FONT_SIZES.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz} pt
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-600 mb-1.5">Style</span>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    aria-label="Toggle bold"
                    aria-pressed={effBold}
                    onClick={() => setTextProp({ bold: !effBold })}
                    className={`h-[34px] rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                      effBold
                        ? 'border-brand bg-blue-50 text-brand'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Toggle italic"
                    aria-pressed={effItalic}
                    onClick={() => setTextProp({ italic: !effItalic })}
                    className={`h-[34px] rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                      effItalic
                        ? 'border-brand bg-blue-50 text-brand'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Italic className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-600 mb-2">Text Color</span>
              <div className="flex items-center gap-2">
                {TEXT_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    title={c.label}
                    aria-label={c.label}
                    onClick={() => setTextProp({ color: c.value })}
                    className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                      effTextColor === c.value ? 'ring-2 ring-offset-2 ring-brand scale-105' : ''
                    }`}
                    style={{ backgroundColor: c.value }}
                  />
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-600 mb-1.5">Background</span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setTextProp({ backgroundColor: 'transparent' })}
                  className={`py-1.5 text-xs rounded-md border cursor-pointer transition-colors ${
                    effTextBg === 'transparent'
                      ? 'border-brand bg-blue-50 text-brand font-medium'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Transparent
                </button>
                <button
                  type="button"
                  onClick={() => setTextProp({ backgroundColor: '#FFFFFF' })}
                  className={`py-1.5 text-xs rounded-md border cursor-pointer transition-colors ${
                    effTextBg === '#FFFFFF'
                      ? 'border-brand bg-blue-50 text-brand font-medium'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  White Mask
                </button>
              </div>
            </div>
          </div>
        )}

        {/* CHECKMARK CONTROLS */}
        {showCheckControls && (
          <div className="space-y-4">
            <div>
              <span className="block text-xs font-medium text-slate-600 mb-1.5">Symbol</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'check', label: 'Check', icon: Check },
                    { id: 'cross', label: 'Cross', icon: XIcon },
                    { id: 'dot', label: 'Dot', icon: Circle },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const activeSym: CheckSymbol =
                    selectedAnnotation?.type === 'check'
                      ? selectedAnnotation.symbol
                      : toolDefaults.checkSymbol;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        if (selectedAnnotation?.type === 'check') {
                          onUpdateSelected({ symbol: id });
                        }
                        onChangeDefaults({ checkSymbol: id });
                      }}
                      className={`py-2 px-2 rounded-md border flex flex-col items-center gap-1 text-[11px] cursor-pointer transition-colors ${
                        activeSym === id
                          ? 'border-brand bg-blue-50 text-brand font-medium'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-600 mb-2">Ink Color</span>
              <div className="flex items-center gap-2">
                {TEXT_COLORS.map((c) => {
                  const activeColor =
                    selectedAnnotation?.type === 'check'
                      ? selectedAnnotation.color
                      : toolDefaults.checkColor;
                  return (
                    <button
                      key={c.value}
                      type="button"
                      title={c.label}
                      aria-label={c.label}
                      onClick={() => {
                        if (selectedAnnotation?.type === 'check') {
                          onUpdateSelected({ color: c.value });
                        }
                        onChangeDefaults({ checkColor: c.value });
                      }}
                      className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                        activeColor === c.value ? 'ring-2 ring-offset-2 ring-brand scale-105' : ''
                      }`}
                      style={{ backgroundColor: c.value }}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* FREEHAND DRAW CONTROLS */}
        {showDrawControls && (
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-600">Stroke Width</span>
                <span className="font-mono text-slate-500 tabular-nums">
                  {(selectedAnnotation?.type === 'draw'
                    ? selectedAnnotation.strokeWidth
                    : toolDefaults.drawStrokeWidth
                  ).toFixed(1)}{' '}
                  pt
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={8}
                step={0.5}
                value={
                  selectedAnnotation?.type === 'draw'
                    ? selectedAnnotation.strokeWidth
                    : toolDefaults.drawStrokeWidth
                }
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (selectedAnnotation?.type === 'draw') {
                    onUpdateSelected({ strokeWidth: val });
                  }
                  onChangeDefaults({ drawStrokeWidth: val });
                }}
                className="w-full accent-brand"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-600 mb-2">Pen Color</span>
              <div className="flex items-center gap-2">
                {TEXT_COLORS.map((c) => {
                  const activeColor =
                    selectedAnnotation?.type === 'draw'
                      ? selectedAnnotation.color
                      : toolDefaults.drawColor;
                  return (
                    <button
                      key={c.value}
                      type="button"
                      title={c.label}
                      aria-label={c.label}
                      onClick={() => {
                        if (selectedAnnotation?.type === 'draw') {
                          onUpdateSelected({ color: c.value });
                        }
                        onChangeDefaults({ drawColor: c.value });
                      }}
                      className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                        activeColor === c.value ? 'ring-2 ring-offset-2 ring-brand scale-105' : ''
                      }`}
                      style={{ backgroundColor: c.value }}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* HIGHLIGHT CONTROLS */}
        {showHighlightControls && (
          <div className="space-y-4">
            <div>
              <span className="block text-xs font-medium text-slate-600 mb-2">Marker Color</span>
              <div className="flex items-center gap-2">
                {HIGHLIGHT_COLORS.map((c) => {
                  const activeColor =
                    selectedAnnotation?.type === 'highlight'
                      ? selectedAnnotation.color
                      : toolDefaults.highlightColor;
                  return (
                    <button
                      key={c.value}
                      type="button"
                      title={c.label}
                      aria-label={c.label}
                      onClick={() => {
                        if (selectedAnnotation?.type === 'highlight') {
                          onUpdateSelected({ color: c.value });
                        }
                        onChangeDefaults({ highlightColor: c.value });
                      }}
                      className={`w-7 h-7 rounded-full border border-slate-300 cursor-pointer transition-transform ${
                        activeColor === c.value ? 'ring-2 ring-offset-2 ring-brand scale-105' : ''
                      }`}
                      style={{ backgroundColor: c.value }}
                    />
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-600">Opacity</span>
                <span className="font-mono text-slate-500 tabular-nums">
                  {Math.round(
                    (selectedAnnotation?.type === 'highlight'
                      ? selectedAnnotation.opacity
                      : toolDefaults.highlightOpacity) * 100
                  )}
                  %
                </span>
              </div>
              <input
                type="range"
                min={0.15}
                max={0.7}
                step={0.05}
                value={
                  selectedAnnotation?.type === 'highlight'
                    ? selectedAnnotation.opacity
                    : toolDefaults.highlightOpacity
                }
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (selectedAnnotation?.type === 'highlight') {
                    onUpdateSelected({ opacity: val });
                  }
                  onChangeDefaults({ highlightOpacity: val });
                }}
                className="w-full accent-brand"
              />
            </div>
          </div>
        )}

        {/* WHITEOUT CONTROLS */}
        {showWhiteoutControls && (
          <div className="space-y-3">
            <span className="block text-xs font-medium text-slate-600">Cover Color</span>
            <div className="space-y-1.5">
              {WHITEOUT_COLORS.map((c) => {
                const activeColor =
                  selectedAnnotation?.type === 'whiteout'
                    ? selectedAnnotation.color
                    : toolDefaults.whiteoutColor;
                return (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => {
                      if (selectedAnnotation?.type === 'whiteout') {
                        onUpdateSelected({ color: c.value });
                      }
                      onChangeDefaults({ whiteoutColor: c.value });
                    }}
                    className={`w-full px-3 py-2 rounded-lg border flex items-center gap-2.5 text-xs cursor-pointer transition-colors ${
                      activeColor === c.value
                        ? 'border-brand bg-blue-50 text-brand font-medium'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded border border-slate-300 shrink-0"
                      style={{ backgroundColor: c.value }}
                    />
                    {c.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Drag over text to cover it, then switch to Text to type over it. The original text stays in
              the PDF and can still be copied, so do not use this to hide private information.
            </p>
          </div>
        )}

        {/* SIGNATURE CONTROLS */}
        {showSignatureControls && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600">Saved Signatures</span>
              <button
                type="button"
                onClick={onOpenSignatureModal}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:text-brand cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                New
              </button>
            </div>

            {savedSignatures.length === 0 ? (
              <button
                type="button"
                onClick={onOpenSignatureModal}
                className="w-full py-6 px-4 rounded-lg border-2 border-dashed border-slate-300 hover:border-brand hover:bg-blue-50/40 flex flex-col items-center gap-2 text-xs text-slate-600 cursor-pointer transition-colors"
              >
                <PenLine className="w-5 h-5 text-slate-400" />
                <span className="font-medium text-slate-800">Create your signature</span>
                <span className="text-[11px] text-slate-500">Draw, type, or upload PNG</span>
              </button>
            ) : (
              <div className="space-y-2">
                {savedSignatures.map((sig) => {
                  const isActive = sig.id === activeSignatureId;
                  return (
                    <div
                      key={sig.id}
                      className={`pdf-paper group relative rounded-lg border p-2.5 transition-colors ${
                        isActive
                          ? 'border-brand ring-1 ring-brand bg-white'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectSignature(sig.id)}
                        className="w-full flex flex-col items-center cursor-pointer"
                      >
                        <img
                          src={sig.dataUrl}
                          alt={sig.label}
                          className="max-h-12 max-w-full object-contain"
                        />
                        <span className="mt-1.5 text-[11px] text-slate-500 truncate max-w-full">
                          {sig.label}
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${sig.label}`}
                        onClick={() => onDeleteSignature(sig.id)}
                        className="absolute top-1.5 right-1.5 p-1 rounded bg-surface/90 text-slate-400 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Click anywhere on a page to place the selected signature.
                </p>
              </div>
            )}
          </div>
        )}

        {/* SELECTED ITEM GEOMETRY */}
        {selectedAnnotation && (
          <div className="pt-4 border-t border-slate-200/80">
            <span className="block text-xs font-medium text-slate-600 mb-2">Position &amp; Size</span>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums text-slate-600">
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-slate-50 border border-slate-200/80">
                <span className="text-slate-400">X</span>
                <span>{Math.round(selectedAnnotation.x)}</span>
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-slate-50 border border-slate-200/80">
                <span className="text-slate-400">Y</span>
                <span>{Math.round(selectedAnnotation.y)}</span>
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-slate-50 border border-slate-200/80">
                <span className="text-slate-400">W</span>
                <span>{Math.round(selectedAnnotation.width)}</span>
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-slate-50 border border-slate-200/80">
                <span className="text-slate-400">H</span>
                <span>{Math.round(selectedAnnotation.height)}</span>
              </div>
            </div>
          </div>
        )}

        {/* DOCUMENT SUMMARY & EXPORT OPTIONS */}
        <div className="pt-4 border-t border-slate-200/80 space-y-4">
          <div>
            <span className="block text-xs font-semibold text-slate-800 mb-2">Export Options</span>
            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={exportOptions.flattenForms}
                onChange={(e) => onChangeExportOptions({ flattenForms: e.target.checked })}
                className="mt-0.5 rounded border-slate-300 text-brand focus:ring-brand"
              />
              <span>
                <span className="font-medium text-slate-800 block">Flatten forms on export</span>
                <span className="text-[11px] text-slate-500 leading-snug block mt-0.5">
                  Locks filled fields into the page so they look identical in every PDF viewer.
                </span>
              </span>
            </label>
          </div>

          <div className="pt-3 border-t border-slate-200/80 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-slate-600">
              <span>Pages</span>
              <span className="font-mono tabular-nums text-slate-900">{totalPages}</span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <span>Added annotations</span>
              <span className="font-mono tabular-nums text-slate-900">{totalEdits}</span>
            </div>
            {totalFormCount > 0 && (
              <div className="flex items-center justify-between text-slate-600">
                <span>Form fields filled</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {filledFormCount} / {totalFormCount}
                </span>
              </div>
            )}
          </div>

          {totalEdits > 0 && (
            <div className="pt-2">
              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="w-full py-2 px-3 rounded-lg border border-slate-200 hover:border-red-200 hover:bg-red-50 hover:text-red-700 text-xs font-medium text-slate-600 transition-colors cursor-pointer"
                >
                  Clear All Annotations
                </button>
              ) : (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 space-y-2">
                  <p className="text-xs text-red-800 font-medium">Remove all {totalEdits} edits?</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="py-1.5 text-xs font-medium rounded bg-surface border border-slate-200 text-slate-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClearAllEdits();
                        setConfirmClear(false);
                      }}
                      className="py-1.5 text-xs font-medium rounded bg-red-600 text-white hover:bg-red-700 cursor-pointer"
                    >
                      Clear All
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Subtle keyboard hints */}
          <div className="pt-3 border-t border-slate-200/80 text-[11px] text-slate-400 space-y-1">
            <div className="flex justify-between">
              <span>Tools</span>
              <span className="font-mono">V · T · C · S · D · H · W</span>
            </div>
            <div className="flex justify-between">
              <span>Undo / Redo</span>
              <span className="font-mono">{/Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘Z / ⇧⌘Z' : 'Ctrl+Z / Ctrl+Y'}</span>
            </div>
            <div className="flex justify-between">
              <span>Nudge / Delete</span>
              <span className="font-mono">Arrows / Del</span>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
