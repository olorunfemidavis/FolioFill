export type ToolType =
  | 'select'
  | 'text'
  | 'check'
  | 'sign'
  | 'draw'
  | 'highlight'
  | 'whiteout'
  | 'date';

export type PdfFontFamily = 'helvetica' | 'times' | 'courier';

export type CheckSymbol = 'check' | 'cross' | 'dot';

export interface BaseAnnotation {
  id: string;
  pageId: string;
  x: number; // PDF points from visual left
  y: number; // PDF points from visual top
  width: number; // PDF points
  height: number; // PDF points
}

export interface TextAnnotation extends BaseAnnotation {
  type: 'text';
  text: string;
  fontSize: number;
  fontFamily: PdfFontFamily;
  color: string;
  bold: boolean;
  italic: boolean;
  backgroundColor: 'transparent' | '#FFFFFF';
}

export interface CheckAnnotation extends BaseAnnotation {
  type: 'check';
  symbol: CheckSymbol;
  color: string;
}

export interface SignatureAnnotation extends BaseAnnotation {
  type: 'signature';
  dataUrl: string; // Transparent PNG data URL
  aspectRatio: number;
}

export interface DrawPoint {
  x: number; // Visual PDF points
  y: number;
}

export interface DrawAnnotation extends BaseAnnotation {
  type: 'draw';
  points: DrawPoint[];
  color: string;
  strokeWidth: number;
}

export interface HighlightAnnotation extends BaseAnnotation {
  type: 'highlight';
  color: string;
  opacity: number;
}

export interface WhiteoutAnnotation extends BaseAnnotation {
  type: 'whiteout';
  color: string;
}

export type PdfAnnotation =
  | TextAnnotation
  | CheckAnnotation
  | SignatureAnnotation
  | DrawAnnotation
  | HighlightAnnotation
  | WhiteoutAnnotation;

export interface AcroFormFieldWidget {
  id: string;
  pageId: string;
  fieldName: string;
  fieldType: 'text' | 'checkbox' | 'radio' | 'select';
  x: number;
  y: number;
  width: number;
  height: number;
  multiline?: boolean;
  fontSize?: number;
  exportValue?: string;
  options?: string[];
  defaultValue: string | boolean;
}

export interface PageMeta {
  id: string;
  /** 0-based index in the original PDF bytes, or null if user added a blank page */
  sourcePageIndex: number | null;
  /** Base visual dimensions at scale 1 (accounting for original PDF rotation) */
  baseWidth: number;
  baseHeight: number;
  /** Additional user-applied clockwise rotation in degrees (0, 90, 180, 270) */
  addedRotation: number;
}

export interface SavedSignature {
  id: string;
  label: string;
  dataUrl: string;
  aspectRatio: number;
}

export interface ToolDefaults {
  fontSize: number;
  fontFamily: PdfFontFamily;
  textColor: string;
  bold: boolean;
  italic: boolean;
  textBackground: 'transparent' | '#FFFFFF';
  checkSymbol: CheckSymbol;
  checkColor: string;
  drawColor: string;
  drawStrokeWidth: number;
  highlightColor: string;
  highlightOpacity: number;
  whiteoutColor: string;
  dateFormat: 'MMM D, YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD' | 'DD/MM/YYYY';
}

export interface ExportOptions {
  flattenForms: boolean;
}

export interface EditorHistoryState {
  annotations: PdfAnnotation[];
  formValues: Record<string, string | boolean>;
  pages: PageMeta[];
}
