import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import {
  PDFDocument,
  StandardFonts,
  rgb,
  degrees,
  LineCapStyle,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib';
import type {
  AcroFormFieldWidget,
  ExportOptions,
  PageMeta,
  PdfAnnotation,
  PdfFontFamily,
  TextAnnotation,
} from '../types/pdf';

// Configure local bundled worker: 100% client-side, zero external CDN dependencies
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

// Scan decoders, Asian character maps and stand-in fonts, copied into the build by vite.config.ts
const PDFJS_FILES = `/assets/pdfjs-${pdfjsLib.version}`;

/** Thrown for PDFs with a password or editing restrictions, which pdf-lib cannot save correctly. */
export class ProtectedPdfError extends Error {
  constructor() {
    super('This PDF is protected, so it cannot be edited here. Remove its password or restrictions first.');
    this.name = 'ProtectedPdfError';
  }
}

export interface LoadedPdfResult {
  pdfProxy: pdfjsLib.PDFDocumentProxy;
  pages: PageMeta[];
  formWidgets: AcroFormFieldWidget[];
  initialFormValues: Record<string, string | boolean>;
}

/**
 * Loads a PDF byte buffer via pdf.js and extracts page metadata + native AcroForm widgets.
 * Always clones the bytes so the caller's Uint8Array buffer stays intact for pdf-lib export.
 */
export async function loadPdfDocument(bytes: Uint8Array): Promise<LoadedPdfResult> {
  const loadingTask = pdfjsLib.getDocument({
    data: bytes.slice(),
    useSystemFonts: true,
    wasmUrl: new URL(`${PDFJS_FILES}/wasm/`, window.location.origin).href,
    cMapUrl: new URL(`${PDFJS_FILES}/cmaps/`, window.location.origin).href,
    standardFontDataUrl: new URL(`${PDFJS_FILES}/standard_fonts/`, window.location.origin).href,
  });

  let pdfProxy: pdfjsLib.PDFDocumentProxy;
  try {
    pdfProxy = await loadingTask.promise;
  } catch (err) {
    if (err instanceof Error && err.name === 'PasswordException') throw new ProtectedPdfError();
    throw err;
  }

  // Files with only an owner password open without a prompt, but pdf-lib would save them corrupted
  const { isEncrypted } = await PDFDocument.load(bytes.slice(), {
    ignoreEncryption: true,
    updateMetadata: false,
  });
  if (isEncrypted) {
    await loadingTask.destroy();
    throw new ProtectedPdfError();
  }

  const pages: PageMeta[] = [];
  const formWidgets: AcroFormFieldWidget[] = [];
  const initialFormValues: Record<string, string | boolean> = {};

  for (let i = 1; i <= pdfProxy.numPages; i++) {
    const page = await pdfProxy.getPage(i);
    const viewport = page.getViewport({ scale: 1 });
    const pageId = `page-orig-${i - 1}`;

    pages.push({
      id: pageId,
      sourcePageIndex: i - 1,
      baseWidth: viewport.width,
      baseHeight: viewport.height,
      addedRotation: 0,
    });

    try {
      const annotations = await page.getAnnotations();
      for (let aIdx = 0; aIdx < annotations.length; aIdx++) {
        const annot = annotations[aIdx] as Record<string, unknown>;
        if (annot.subtype !== 'Widget' || !annot.fieldName || !Array.isArray(annot.rect)) {
          continue;
        }
        if (annot.pushButton) continue;

        const fieldName = String(annot.fieldName);
        const rect = annot.rect as [number, number, number, number];
        const [vx1, vy1] = viewport.convertToViewportPoint(rect[0], rect[1]) as [number, number];
        const [vx2, vy2] = viewport.convertToViewportPoint(rect[2], rect[3]) as [number, number];
        const x = Math.min(vx1, vx2);
        const y = Math.min(vy1, vy2);
        const width = Math.abs(vx2 - vx1);
        const height = Math.abs(vy2 - vy1);

        if (width < 4 || height < 4) continue;

        const fieldTypeRaw = String(annot.fieldType || '');
        const widgetId = `widget-${pageId}-${aIdx}-${fieldName}`;

        if (fieldTypeRaw === 'Tx') {
          const defaultVal = typeof annot.fieldValue === 'string' ? annot.fieldValue : '';
          formWidgets.push({
            id: widgetId,
            pageId,
            fieldName,
            fieldType: 'text',
            x,
            y,
            width,
            height,
            multiline: Boolean(annot.multiLine),
            fontSize:
              typeof annot.defaultAppearanceData === 'object' &&
              annot.defaultAppearanceData &&
              typeof (annot.defaultAppearanceData as { fontSize?: number }).fontSize === 'number' &&
              (annot.defaultAppearanceData as { fontSize?: number }).fontSize! > 0
                ? (annot.defaultAppearanceData as { fontSize?: number }).fontSize!
                : Math.min(13, Math.max(9, Math.round(height * 0.58))),
            defaultValue: defaultVal,
          });
          if (!(fieldName in initialFormValues)) {
            initialFormValues[fieldName] = defaultVal;
          }
        } else if (fieldTypeRaw === 'Btn') {
          if (annot.radioButton) {
            const exportValue = String(annot.buttonValue || `Option_${aIdx}`);
            const currentVal = typeof annot.fieldValue === 'string' ? annot.fieldValue : '';
            formWidgets.push({
              id: widgetId,
              pageId,
              fieldName,
              fieldType: 'radio',
              x,
              y,
              width,
              height,
              exportValue,
              defaultValue: currentVal,
            });
            if (!(fieldName in initialFormValues)) {
              initialFormValues[fieldName] = currentVal;
            }
          } else {
            const checked =
              annot.fieldValue === 'Yes' ||
              annot.fieldValue === 'On' ||
              annot.fieldValue === true ||
              (typeof annot.fieldValue === 'string' &&
                annot.fieldValue !== '' &&
                annot.fieldValue.toLowerCase() !== 'off');
            formWidgets.push({
              id: widgetId,
              pageId,
              fieldName,
              fieldType: 'checkbox',
              x,
              y,
              width,
              height,
              defaultValue: checked,
            });
            if (!(fieldName in initialFormValues)) {
              initialFormValues[fieldName] = checked;
            }
          }
        } else if (fieldTypeRaw === 'Ch' && Array.isArray(annot.options)) {
          const opts = (annot.options as Array<{ displayValue?: string; exportValue?: string }>)
            .map((o) => o.displayValue || o.exportValue || '')
            .filter(Boolean);
          const defaultVal =
            Array.isArray(annot.fieldValue) && annot.fieldValue.length > 0
              ? String(annot.fieldValue[0])
              : typeof annot.fieldValue === 'string'
                ? annot.fieldValue
                : '';
          formWidgets.push({
            id: widgetId,
            pageId,
            fieldName,
            fieldType: 'select',
            x,
            y,
            width,
            height,
            options: opts,
            defaultValue: defaultVal,
          });
          if (!(fieldName in initialFormValues)) {
            initialFormValues[fieldName] = defaultVal;
          }
        }
      }
    } catch {
      // Some malformed PDFs fail getAnnotations; gracefully ignore native forms for that page
    }
  }

  return { pdfProxy, pages, formWidgets, initialFormValues };
}

/**
 * Helper: get visual width/height of a page considering additional user rotation.
 */
export function getEffectivePageSize(page: PageMeta): { width: number; height: number } {
  const rot = ((page.addedRotation % 360) + 360) % 360;
  if (rot === 90 || rot === 270) {
    return { width: page.baseHeight, height: page.baseWidth };
  }
  return { width: page.baseWidth, height: page.baseHeight };
}

/**
 * Turns an item with its page, 90 degrees clockwise, so it stays over the same content.
 * Text, ticks and signatures stay upright and keep their centre.
 */
export function rotateAnnotationClockwise(
  annot: PdfAnnotation,
  page: { width: number; height: number }
): PdfAnnotation {
  const { x, y, width, height } = annot;
  if (annot.type === 'highlight' || annot.type === 'whiteout' || annot.type === 'draw') {
    const turned = { x: page.height - (y + height), y: x, width: height, height: width };
    return annot.type === 'draw'
      ? { ...annot, ...turned, points: annot.points.map((p) => ({ x: page.height - p.y, y: p.x })) }
      : { ...annot, ...turned };
  }
  const left = page.height - (y + height / 2) - width / 2;
  const top = x + width / 2 - height / 2;
  return {
    ...annot,
    x: Math.max(0, Math.min(page.height - width, left)),
    y: Math.max(0, Math.min(page.width - height, top)),
  };
}

function hexToRgb(hex: string) {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  return rgb(Number.isFinite(r) ? r : 0, Number.isFinite(g) ? g : 0, Number.isFinite(b) ? b : 0);
}

/**
 * Maps a visual coordinate (vx, vy) in top-left origin PDF points on a page with
 * total clockwise rotation `rot` into unrotated PDF page coordinates inside CropBox.
 */
function visualToPdfPoint(
  vx: number,
  vy: number,
  cropBox: { x: number; y: number; width: number; height: number },
  rot: number
): { x: number; y: number } {
  const normRot = ((rot % 360) + 360) % 360;
  switch (normRot) {
    case 90:
      return { x: cropBox.x + vy, y: cropBox.y + vx };
    case 180:
      return { x: cropBox.x + (cropBox.width - vx), y: cropBox.y + vy };
    case 270:
      return { x: cropBox.x + (cropBox.width - vy), y: cropBox.y + (cropBox.height - vx) };
    case 0:
    default:
      return { x: cropBox.x + vx, y: cropBox.y + (cropBox.height - vy) };
  }
}

/**
 * Maps a visual rectangle (vx, vy, vw, vh) with top-left (vx, vy) to the bottom-left anchor
 * expected by pdf-lib drawRectangle / drawImage when passed `rotate: degrees(normRot)`.
 */
function visualRectToPdfOrigin(
  vx: number,
  vy: number,
  _vw: number,
  vh: number,
  cropBox: { x: number; y: number; width: number; height: number },
  rot: number
): { x: number; y: number; rotate: ReturnType<typeof degrees> } {
  const normRot = ((rot % 360) + 360) % 360;
  // In pdf-lib, drawRectangle/drawImage anchor at visual bottom-left (vx, vy + vh)
  const pt = visualToPdfPoint(vx, vy + vh, cropBox, normRot);
  return { x: pt.x, y: pt.y, rotate: degrees(normRot) };
}

function getStandardFontEnum(family: PdfFontFamily, bold: boolean, italic: boolean): StandardFonts {
  if (family === 'times') {
    if (bold && italic) return StandardFonts.TimesRomanBoldItalic;
    if (bold) return StandardFonts.TimesRomanBold;
    if (italic) return StandardFonts.TimesRomanItalic;
    return StandardFonts.TimesRoman;
  }
  if (family === 'courier') {
    if (bold && italic) return StandardFonts.CourierBoldOblique;
    if (bold) return StandardFonts.CourierBold;
    if (italic) return StandardFonts.CourierOblique;
    return StandardFonts.Courier;
  }
  if (bold && italic) return StandardFonts.HelveticaBoldOblique;
  if (bold) return StandardFonts.HelveticaBold;
  if (italic) return StandardFonts.HelveticaOblique;
  return StandardFonts.Helvetica;
}

function getCssFontFamily(family: PdfFontFamily): string {
  if (family === 'times') return '"Times New Roman", Times, Georgia, serif';
  if (family === 'courier') return '"Courier New", Courier, monospace';
  return 'Helvetica, Arial, "DM Sans", sans-serif';
}

function canEncodeWinAnsi(font: PDFFont, text: string): boolean {
  try {
    font.encodeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Fallback high-DPI PNG rasterizer for text containing non-WinAnsi Unicode characters
 * (e.g., CJK, Arabic, Cyrillic, emojis, special symbols) so export never fails.
 */
async function rasterizeUnicodeTextToPng(
  annot: TextAnnotation,
  rawLines: string[]
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const scale = 3;
  const lineHeight = annot.fontSize * 1.25;
  const paddingX = 2;
  const paddingY = 2;
  const width = Math.max(annot.width, 40);
  const weight = annot.bold ? 'bold' : 'normal';
  const style = annot.italic ? 'italic' : 'normal';
  const cssFont = `${style} ${weight} ${annot.fontSize}px ${getCssFontFamily(annot.fontFamily)}`;

  const canvas = document.createElement('canvas');
  const measure = canvas.getContext('2d')!;
  measure.font = cssFont;
  const lines = rawLines.flatMap((line) =>
    wrapLineToWidth(line, (text) => measure.measureText(text).width, width - paddingX * 2)
  );
  const height = Math.max(annot.height, lines.length * lineHeight + paddingY * 2);

  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  if (annot.backgroundColor !== 'transparent') {
    ctx.fillStyle = annot.backgroundColor;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.fillStyle = annot.color;
  ctx.font = cssFont;
  ctx.textBaseline = 'top';

  lines.forEach((line, idx) => {
    ctx.fillText(line, paddingX, paddingY + idx * lineHeight);
  });

  const dataUrl = canvas.toDataURL('image/png');
  const res = await fetch(dataUrl);
  const arrBuf = await res.arrayBuffer();
  return { bytes: new Uint8Array(arrBuf), width, height };
}

/** Wraps a line the way the editor shows it, splitting any word too long for the box. */
function wrapLineToWidth(line: string, widthOf: (text: string) => number, maxWidth: number): string[] {
  if (!line) return [''];
  if (maxWidth <= 20) return [line];

  const result: string[] = [];
  let current = '';

  for (const [index, word] of line.split(' ').entries()) {
    const candidate = index > 0 ? `${current} ${word}` : word;
    if (widthOf(candidate) <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current.trim()) result.push(current);
    current = '';
    for (const { segment } of new Intl.Segmenter().segment(word)) {
      if (current && widthOf(current + segment) > maxWidth) {
        result.push(current);
        current = '';
      }
      current += segment;
    }
  }
  result.push(current);
  return result;
}

async function dataUrlToBytes(dataUrl: string): Promise<Uint8Array> {
  const res = await fetch(dataUrl);
  const buf = await res.arrayBuffer();
  return new Uint8Array(buf);
}

/**
 * Compiles all user edits (native form values, page rotations, added blank pages,
 * text, checkmarks, signatures, drawings, highlights, whiteouts) into a clean PDF Uint8Array.
 */
export async function exportEditedPdf(
  originalBytes: Uint8Array,
  pages: PageMeta[],
  annotations: PdfAnnotation[],
  formValues: Record<string, string | boolean>,
  formWidgets: AcroFormFieldWidget[],
  options: ExportOptions
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(originalBytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });

  // Form values the built-in PDF font cannot write (e.g. Yoruba tone marks), drawn as text instead
  const drawnFieldValues: TextAnnotation[] = [];

  // 1. Populate native AcroForm fields if present
  if (formWidgets.length > 0) {
    try {
      const form = pdfDoc.getForm();
      const handledNames = new Set<string>();
      const formFont = await pdfDoc.embedFont(StandardFonts.Helvetica);

      for (const widget of formWidgets) {
        if (handledNames.has(widget.fieldName)) continue;
        handledNames.add(widget.fieldName);
        if (!(widget.fieldName in formValues)) continue;

        const val = formValues[widget.fieldName];
        try {
          if (
            (widget.fieldType === 'text' || widget.fieldType === 'select') &&
            typeof val === 'string' &&
            !val.split('\n').every((line) => canEncodeWinAnsi(formFont, line))
          ) {
            // One such value would make the whole export fail, so swap the field for drawn text
            for (const w of formWidgets) {
              if (w.fieldName !== widget.fieldName) continue;
              const fontSize = w.fontSize ?? 11;
              drawnFieldValues.push({
                id: `field-text-${w.id}`,
                pageId: w.pageId,
                type: 'text',
                x: w.x,
                y: w.multiline ? w.y : w.y + Math.max(0, (w.height - fontSize * 1.25 - 4) / 2),
                width: w.width,
                height: fontSize * 1.25 + 4,
                text: val,
                fontSize,
                fontFamily: 'helvetica',
                color: '#0F172A',
                bold: false,
                italic: false,
                backgroundColor: 'transparent',
              });
            }
            form.removeField(form.getField(widget.fieldName));
            continue;
          }
          if (widget.fieldType === 'text') {
            const tf = form.getTextField(widget.fieldName);
            tf.setText(typeof val === 'string' ? val : '');
          } else if (widget.fieldType === 'checkbox') {
            const cb = form.getCheckBox(widget.fieldName);
            if (val === true) cb.check();
            else cb.uncheck();
          } else if (widget.fieldType === 'radio') {
            const rg = form.getRadioGroup(widget.fieldName);
            if (typeof val === 'string' && val) {
              rg.select(val);
            }
          } else if (widget.fieldType === 'select') {
            const dd = form.getDropdown(widget.fieldName);
            if (typeof val === 'string' && val) {
              dd.select(val);
            }
          }
        } catch {
          // Ignore individual incompatible AcroForm fields gracefully
        }
      }

      if (options.flattenForms) {
        try {
          form.flatten();
        } catch {
          // Fallback if PDF form cannot be flattened cleanly
        }
      }
    } catch {
      // Document may not have an AcroForm dictionary
    }
  }

  // 2. Build a mapping from pageId -> PDFPage (applying rotations and adding any new blank pages)
  const existingPages = pdfDoc.getPages();
  const pageMap = new Map<string, PDFPage>();

  // Track which original pages were kept
  const keptOrigIndices = new Set<number>();

  for (const meta of pages) {
    if (meta.sourcePageIndex !== null && existingPages[meta.sourcePageIndex]) {
      const pdfPage = existingPages[meta.sourcePageIndex];
      keptOrigIndices.add(meta.sourcePageIndex);
      if (meta.addedRotation !== 0) {
        const currentRot = pdfPage.getRotation().angle;
        pdfPage.setRotation(degrees((currentRot + meta.addedRotation) % 360));
      }
      pageMap.set(meta.id, pdfPage);
    } else {
      const blankPage = pdfDoc.addPage([meta.baseWidth, meta.baseHeight]);
      if (meta.addedRotation !== 0) {
        blankPage.setRotation(degrees(meta.addedRotation % 360));
      }
      pageMap.set(meta.id, blankPage);
    }
  }

  // Remove any original pages the user deleted (in reverse index order so indices stay valid)
  for (let i = existingPages.length - 1; i >= 0; i--) {
    if (!keptOrigIndices.has(i)) {
      pdfDoc.removePage(i);
    }
  }

  // Cache embedded standard fonts
  const fontCache = new Map<StandardFonts, PDFFont>();
  const getFont = async (fontEnum: StandardFonts) => {
    let f = fontCache.get(fontEnum);
    if (!f) {
      f = await pdfDoc.embedFont(fontEnum);
      fontCache.set(fontEnum, f);
    }
    return f;
  };

  // Sort annotations by layer order so whiteout/highlights sit cleanly behind text/signatures/drawings
  const layerOrder: Record<PdfAnnotation['type'], number> = {
    whiteout: 1,
    highlight: 2,
    draw: 3,
    text: 4,
    check: 5,
    signature: 6,
  };

  const sortedAnnotations = [...drawnFieldValues, ...annotations].sort(
    (a, b) => layerOrder[a.type] - layerOrder[b.type]
  );

  // 3. Render every annotation onto its target PDF page
  for (const annot of sortedAnnotations) {
    const pdfPage = pageMap.get(annot.pageId);
    if (!pdfPage) continue;

    const cropBox = pdfPage.getCropBox();
    const pageRot = ((pdfPage.getRotation().angle % 360) + 360) % 360;

    if (annot.type === 'whiteout') {
      const origin = visualRectToPdfOrigin(
        annot.x,
        annot.y,
        annot.width,
        annot.height,
        cropBox,
        pageRot
      );
      pdfPage.drawRectangle({
        x: origin.x,
        y: origin.y,
        width: annot.width,
        height: annot.height,
        color: hexToRgb(annot.color),
        rotate: origin.rotate,
      });
    } else if (annot.type === 'highlight') {
      const origin = visualRectToPdfOrigin(
        annot.x,
        annot.y,
        annot.width,
        annot.height,
        cropBox,
        pageRot
      );
      pdfPage.drawRectangle({
        x: origin.x,
        y: origin.y,
        width: annot.width,
        height: annot.height,
        color: hexToRgb(annot.color),
        opacity: annot.opacity,
        rotate: origin.rotate,
      });
    } else if (annot.type === 'draw') {
      if (annot.points.length < 2) continue;
      const color = hexToRgb(annot.color);
      for (let i = 1; i < annot.points.length; i++) {
        const p1 = visualToPdfPoint(
          annot.points[i - 1].x,
          annot.points[i - 1].y,
          cropBox,
          pageRot
        );
        const p2 = visualToPdfPoint(annot.points[i].x, annot.points[i].y, cropBox, pageRot);
        pdfPage.drawLine({
          start: p1,
          end: p2,
          thickness: annot.strokeWidth,
          color,
          lineCap: LineCapStyle.Round,
        });
      }
    } else if (annot.type === 'check') {
      const color = hexToRgb(annot.color);
      const size = Math.min(annot.width, annot.height);
      const stroke = Math.max(1.6, size * 0.14);

      if (annot.symbol === 'check') {
        const p1 = visualToPdfPoint(
          annot.x + annot.width * 0.16,
          annot.y + annot.height * 0.54,
          cropBox,
          pageRot
        );
        const p2 = visualToPdfPoint(
          annot.x + annot.width * 0.42,
          annot.y + annot.height * 0.8,
          cropBox,
          pageRot
        );
        const p3 = visualToPdfPoint(
          annot.x + annot.width * 0.86,
          annot.y + annot.height * 0.22,
          cropBox,
          pageRot
        );
        pdfPage.drawLine({ start: p1, end: p2, thickness: stroke, color, lineCap: LineCapStyle.Round });
        pdfPage.drawLine({ start: p2, end: p3, thickness: stroke, color, lineCap: LineCapStyle.Round });
      } else if (annot.symbol === 'cross') {
        const tl = visualToPdfPoint(
          annot.x + annot.width * 0.2,
          annot.y + annot.height * 0.2,
          cropBox,
          pageRot
        );
        const br = visualToPdfPoint(
          annot.x + annot.width * 0.8,
          annot.y + annot.height * 0.8,
          cropBox,
          pageRot
        );
        const tr = visualToPdfPoint(
          annot.x + annot.width * 0.8,
          annot.y + annot.height * 0.2,
          cropBox,
          pageRot
        );
        const bl = visualToPdfPoint(
          annot.x + annot.width * 0.2,
          annot.y + annot.height * 0.8,
          cropBox,
          pageRot
        );
        pdfPage.drawLine({ start: tl, end: br, thickness: stroke, color, lineCap: LineCapStyle.Round });
        pdfPage.drawLine({ start: tr, end: bl, thickness: stroke, color, lineCap: LineCapStyle.Round });
      } else {
        const center = visualToPdfPoint(
          annot.x + annot.width * 0.5,
          annot.y + annot.height * 0.5,
          cropBox,
          pageRot
        );
        pdfPage.drawCircle({
          x: center.x,
          y: center.y,
          size: size * 0.32,
          color,
        });
      }
    } else if (annot.type === 'signature') {
      try {
        const pngBytes = await dataUrlToBytes(annot.dataUrl);
        const embeddedImg = await pdfDoc.embedPng(pngBytes);
        const origin = visualRectToPdfOrigin(
          annot.x,
          annot.y,
          annot.width,
          annot.height,
          cropBox,
          pageRot
        );
        pdfPage.drawImage(embeddedImg, {
          x: origin.x,
          y: origin.y,
          width: annot.width,
          height: annot.height,
          rotate: origin.rotate,
        });
      } catch {
        // Skip invalid image gracefully
      }
    } else if (annot.type === 'text') {
      const rawText = annot.text;
      if (!rawText.trim()) continue;

      const fontEnum = getStandardFontEnum(annot.fontFamily, annot.bold, annot.italic);
      const font = await getFont(fontEnum);

      const rawLines = rawText.split('\n');
      const allWinAnsi = rawLines.every((l) => canEncodeWinAnsi(font, l));

      if (!allWinAnsi) {
        // Unicode fallback: rasterize at 3x DPI for full international character support
        const raster = await rasterizeUnicodeTextToPng(annot, rawLines);
        const embeddedPng = await pdfDoc.embedPng(raster.bytes);
        const origin = visualRectToPdfOrigin(
          annot.x,
          annot.y,
          raster.width,
          raster.height,
          cropBox,
          pageRot
        );
        pdfPage.drawImage(embeddedPng, {
          x: origin.x,
          y: origin.y,
          width: raster.width,
          height: raster.height,
          rotate: origin.rotate,
        });
        continue;
      }

      const paddingX = 2;
      const paddingY = 2;
      const lineHeight = annot.fontSize * 1.25;
      const wrappedLines = rawLines.flatMap((line) =>
        wrapLineToWidth(
          line,
          (text) => font.widthOfTextAtSize(text, annot.fontSize),
          annot.width - paddingX * 2
        )
      );

      // Draw optional opaque white mask behind text
      if (annot.backgroundColor !== 'transparent') {
        const maskHeight = Math.max(annot.height, wrappedLines.length * lineHeight + paddingY * 2);
        const origin = visualRectToPdfOrigin(
          annot.x,
          annot.y,
          annot.width,
          maskHeight,
          cropBox,
          pageRot
        );
        pdfPage.drawRectangle({
          x: origin.x,
          y: origin.y,
          width: annot.width,
          height: maskHeight,
          color: hexToRgb(annot.backgroundColor),
          rotate: origin.rotate,
        });
      }

      const ascent = font.heightAtSize(annot.fontSize, { descender: false });
      const color = hexToRgb(annot.color);

      wrappedLines.forEach((line, idx) => {
        if (!line) return;
        const visualX = annot.x + paddingX;
        const visualBaselineY = annot.y + paddingY + ascent + idx * lineHeight;
        const pdfPt = visualToPdfPoint(visualX, visualBaselineY, cropBox, pageRot);
        pdfPage.drawText(line, {
          x: pdfPt.x,
          y: pdfPt.y,
          size: annot.fontSize,
          font,
          color,
          rotate: degrees(pageRot),
        });
      });
    }
  }

  return await pdfDoc.save();
}
