import React, { useEffect, useRef, useState } from 'react';
import { X, Trash2, Upload, PenTool, Type } from 'lucide-react';
import type { SavedSignature } from '../types/pdf';

interface SignatureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (signature: SavedSignature) => void;
}

type SignTab = 'draw' | 'type' | 'upload';

const INK_COLORS = [
  { label: 'Carbon Black', value: '#0F172A' },
  { label: 'Fountain Navy', value: '#1E3A8A' },
  { label: 'Cobalt Ink', value: '#1D4ED8' },
];

const TYPE_STYLES = [
  { id: 'script', label: 'Flowing Script', font: '600 64px "Caveat Variable", cursive' },
  { id: 'italic', label: 'Executive Serif', font: 'italic 500 50px Georgia, "Times New Roman", serif' },
  { id: 'clean', label: 'Clean Initials', font: '600 46px "DM Sans", sans-serif' },
];

/**
 * Trims transparent margins around a drawn or typed signature canvas
 * so the exported PNG fits tightly around the ink strokes.
 */
function trimCanvasToPng(sourceCanvas: HTMLCanvasElement): { dataUrl: string; aspectRatio: number } | null {
  const ctx = sourceCanvas.getContext('2d');
  if (!ctx) return null;
  const { width, height } = sourceCanvas;
  const imgData = ctx.getImageData(0, 0, width, height).data;

  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let hasInk = false;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = imgData[(y * width + x) * 4 + 3];
      if (alpha > 10) {
        hasInk = true;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (!hasInk) return null;

  const pad = 12;
  const cropX = Math.max(0, minX - pad);
  const cropY = Math.max(0, minY - pad);
  const cropW = Math.min(width - cropX, maxX - minX + pad * 2);
  const cropH = Math.min(height - cropY, maxY - minY + pad * 2);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = Math.max(1, cropW);
  outCanvas.height = Math.max(1, cropH);
  const outCtx = outCanvas.getContext('2d')!;
  outCtx.drawImage(sourceCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

  return {
    dataUrl: outCanvas.toDataURL('image/png'),
    aspectRatio: cropW / Math.max(1, cropH),
  };
}

export const SignatureModal: React.FC<SignatureModalProps> = ({ isOpen, onClose, onSave }) => {
  const [tab, setTab] = useState<SignTab>('draw');
  const [inkColor, setInkColor] = useState('#0F172A');
  const [strokeWeight, setStrokeWeight] = useState(2.6);
  const [hasDrawing, setHasDrawing] = useState(false);

  const [typedText, setTypedText] = useState('');
  const [typeStyleId, setTypeStyleId] = useState('script');

  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const [removeWhiteBg, setRemoveWhiteBg] = useState(true);
  const [uploadedRawImg, setUploadedRawImg] = useState<HTMLImageElement | null>(null);

  const drawCanvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  // Initialize high-DPI canvas when modal opens on Draw tab
  useEffect(() => {
    if (!isOpen || tab !== 'draw') return;
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 2, 3);
    const cssW = 480;
    const cssH = 180;
    canvas.width = cssW * dpr;
    canvas.height = cssH * dpr;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(dpr, dpr);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }
    setHasDrawing(false);
  }, [isOpen, tab]);

  // Process uploaded image whenever raw image or white-bg toggle changes
  useEffect(() => {
    if (!uploadedRawImg) {
      setUploadedPreview(null);
      return;
    }
    const maxW = 600;
    const scale = Math.min(1, maxW / uploadedRawImg.naturalWidth);
    const w = Math.max(1, Math.round(uploadedRawImg.naturalWidth * scale));
    const h = Math.max(1, Math.round(uploadedRawImg.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(uploadedRawImg, 0, 0, w, h);

    if (removeWhiteBg) {
      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const brightness = (r + g + b) / 3;
        if (brightness > 232) {
          data[i + 3] = 0;
        } else if (brightness > 190) {
          data[i + 3] = Math.round(((232 - brightness) / 42) * data[i + 3]);
        }
      }
      ctx.putImageData(imgData, 0, 0);
    }

    const trimmed = trimCanvasToPng(canvas);
    setUploadedPreview(trimmed ? trimmed.dataUrl : canvas.toDataURL('image/png'));
  }, [uploadedRawImg, removeWhiteBg]);

  if (!isOpen) return null;

  const getLocalPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 480,
      y: ((e.clientY - rect.top) / rect.height) * 180,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getLocalPoint(e);
    isDrawingRef.current = true;
    lastPointRef.current = pt;

    const ctx = drawCanvasRef.current?.getContext('2d');
    if (ctx) {
      ctx.fillStyle = inkColor;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, strokeWeight / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    setHasDrawing(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPointRef.current) return;
    const pt = getLocalPoint(e);
    const ctx = drawCanvasRef.current?.getContext('2d');
    if (ctx) {
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = strokeWeight;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    }
    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    lastPointRef.current = null;
  };

  const clearDrawing = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasDrawing(false);
  };

  const handleImageUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => setUploadedRawImg(img);
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleConfirm = () => {
    if (tab === 'draw') {
      const canvas = drawCanvasRef.current;
      if (!canvas) return;
      const trimmed = trimCanvasToPng(canvas);
      if (!trimmed) return;
      onSave({
        id: `sig-${Date.now()}`,
        label: 'Drawn signature',
        dataUrl: trimmed.dataUrl,
        aspectRatio: trimmed.aspectRatio,
      });
      onClose();
      return;
    }

    if (tab === 'type') {
      const text = typedText.trim();
      if (!text) return;
      const style = TYPE_STYLES.find((s) => s.id === typeStyleId) || TYPE_STYLES[0];
      const canvas = document.createElement('canvas');
      canvas.width = 1000;
      canvas.height = 240;
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = inkColor;
      ctx.font = style.font;
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 30, 120);

      const trimmed = trimCanvasToPng(canvas);
      if (!trimmed) return;
      onSave({
        id: `sig-${Date.now()}`,
        label: text,
        dataUrl: trimmed.dataUrl,
        aspectRatio: trimmed.aspectRatio,
      });
      onClose();
      return;
    }

    if (tab === 'upload' && uploadedPreview) {
      const img = new Image();
      img.onload = () => {
        onSave({
          id: `sig-${Date.now()}`,
          label: 'Uploaded signature',
          dataUrl: uploadedPreview,
          aspectRatio: img.naturalWidth / Math.max(1, img.naturalHeight),
        });
        onClose();
      };
      img.src = uploadedPreview;
    }
  };

  const canSave =
    (tab === 'draw' && hasDrawing) ||
    (tab === 'type' && typedText.trim().length > 0) ||
    (tab === 'upload' && Boolean(uploadedPreview));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="signature-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[560px] bg-surface rounded-xl border border-slate-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 id="signature-modal-title" className="text-base font-semibold text-slate-900">
            Create Signature
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close signature creator"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Segmented Tabs */}
        <div className="px-6 pt-5">
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('draw')}
              className={`flex items-center justify-center gap-2 py-2 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap ${
                tab === 'draw'
                  ? 'bg-raised text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              Draw
            </button>
            <button
              type="button"
              onClick={() => setTab('type')}
              className={`flex items-center justify-center gap-2 py-2 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap ${
                tab === 'type'
                  ? 'bg-raised text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Type className="w-3.5 h-3.5" />
              Type
            </button>
            <button
              type="button"
              onClick={() => setTab('upload')}
              className={`flex items-center justify-center gap-2 py-2 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap ${
                tab === 'upload'
                  ? 'bg-raised text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Upload
            </button>
          </div>
        </div>

        {/* Tab Body */}
        <div className="p-6">
          {tab === 'draw' && (
            <div className="space-y-4">
              <div className="relative rounded-lg border border-slate-200 pdf-paper bg-[#FAFBFD] overflow-hidden">
                <canvas
                  ref={drawCanvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerLeave={handlePointerUp}
                  className="w-full h-[180px] touch-none cursor-crosshair block"
                />
                {/* Subtle baseline guide */}
                <div className="pointer-events-none absolute left-8 right-8 bottom-9 border-b border-dashed border-slate-300" />
                {!hasDrawing && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-slate-400">
                    Sign here using your mouse, trackpad, or finger
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500">Ink</span>
                    <div className="flex items-center gap-1.5">
                      {INK_COLORS.map((c) => (
                        <button
                          key={c.value}
                          type="button"
                          title={c.label}
                          aria-label={c.label}
                          onClick={() => setInkColor(c.value)}
                          className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                            inkColor === c.value ? 'ring-2 ring-offset-2 ring-brand scale-105' : ''
                          }`}
                          style={{ backgroundColor: c.value }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-slate-500">Pen</span>
                    {[
                      { label: 'Fine', v: 1.8 },
                      { label: 'Med', v: 2.6 },
                      { label: 'Bold', v: 4.0 },
                    ].map((w) => (
                      <button
                        key={w.label}
                        type="button"
                        onClick={() => setStrokeWeight(w.v)}
                        className={`px-2 py-1 text-xs rounded border cursor-pointer transition-colors ${
                          strokeWeight === w.v
                            ? 'border-brand bg-blue-50 text-brand font-medium'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {w.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={clearDrawing}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear pad
                </button>
              </div>
            </div>
          )}

          {tab === 'type' && (
            <div className="space-y-4">
              <div>
                <label htmlFor="typed-sig-input" className="block text-xs font-medium text-slate-600 mb-1.5">
                  Full Name or Initials
                </label>
                <input
                  id="typed-sig-input"
                  type="text"
                  autoFocus
                  value={typedText}
                  onChange={(e) => setTypedText(e.target.value)}
                  placeholder="e.g. Jordan Ellis"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:border-brand focus:ring-2 focus:ring-blue-100 outline-none"
                />
              </div>

              <div className="rounded-lg border border-slate-200 pdf-paper bg-[#FAFBFD] h-[124px] flex items-center justify-center px-6 overflow-hidden">
                {typedText.trim() ? (
                  <span
                    className="truncate px-3 max-w-full"
                    style={{
                      color: inkColor,
                      fontFamily:
                        typeStyleId === 'script'
                          ? 'var(--font-signature)'
                          : typeStyleId === 'italic'
                            ? 'Georgia, "Times New Roman", serif'
                            : 'var(--font-sans)',
                      fontStyle: typeStyleId === 'italic' ? 'italic' : 'normal',
                      fontWeight: typeStyleId === 'script' ? 600 : 500,
                      fontSize: typeStyleId === 'script' ? '2.75rem' : '2.1rem',
                    }}
                  >
                    {typedText}
                  </span>
                ) : (
                  <span className="text-sm text-slate-400">Signature preview</span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  {TYPE_STYLES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setTypeStyleId(st.id)}
                      className={`px-2.5 py-1.5 text-xs rounded-md border cursor-pointer transition-colors ${
                        typeStyleId === st.id
                          ? 'border-brand bg-blue-50 text-brand font-medium'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  {INK_COLORS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      title={c.label}
                      aria-label={c.label}
                      onClick={() => setInkColor(c.value)}
                      className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                        inkColor === c.value ? 'ring-2 ring-offset-2 ring-brand scale-105' : ''
                      }`}
                      style={{ backgroundColor: c.value }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'upload' && (
            <div className="space-y-4">
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  handleImageUpload(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />

              <div
                role="button"
                tabIndex={0}
                onClick={() => uploadInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    uploadInputRef.current?.click();
                  }
                }}
                className="h-[180px] rounded-lg border-2 border-dashed border-slate-300 hover:border-slate-400 pdf-paper bg-[#FAFBFD] flex flex-col items-center justify-center p-4 cursor-pointer"
              >
                {uploadedPreview ? (
                  <img
                    src={uploadedPreview}
                    alt="Uploaded signature preview"
                    className="max-h-[140px] max-w-full object-contain"
                  />
                ) : (
                  <>
                    <Upload className="w-6 h-6 text-slate-400 mb-2" />
                    <span className="text-sm font-medium text-slate-700">
                      Choose a PNG or JPG signature image
                    </span>
                    <span className="text-xs text-slate-500 mt-1">
                      Photos on white paper can be automatically made transparent
                    </span>
                  </>
                )}
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={removeWhiteBg}
                  onChange={(e) => setRemoveWhiteBg(e.target.checked)}
                  className="rounded border-slate-300 text-brand focus:ring-brand"
                />
                Remove white paper background automatically
              </label>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSave}
            onClick={handleConfirm}
            className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            Use Signature
          </button>
        </div>
      </div>
    </div>
  );
};
