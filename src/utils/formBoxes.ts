import { readZip, writeZip } from '@docx-editor.dev/core/store';

// Fill-in boxes in a Word form can have a type and a format. The Word editor applies them when
// the box is left and gets them wrong: it reads 05/01/2027 as 1 May, cuts 1250.50 to 1250, and
// refuses all typing in a locked form when it does not know the format. So the boxes are plain
// text while the document is open, and get their own type and format back when it is saved.
// One attribute holds both, because the editor sorts attributes when it saves.
const ORIGINAL = 'foliofill-original';
const TEXT_INPUT = /<w:textInput>(.*?)<\/w:textInput>/gs;
const PLAIN_TEXT_INPUT = new RegExp(
  `<w:textInput ${ORIGINAL}="([a-z]*)\\|([^"]*)"\\s*(?:/>|>(.*?)</w:textInput>)`,
  'gs'
);
const TYPE_TAG = /<w:type w:val="([^"]*)"\s*\/>/;
const FORMAT_TAG = /<w:format w:val="([^"]*)"\s*\/>/;
// Word notes where pages broke last time. In the run that starts a box, it stops all typing there
const PAGE_BREAK_NOTE = /<w:lastRenderedPageBreak\s*\/>(?=<w:fldChar )/g;
const STORY_PART = /^\/?word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/;

function rewriteParts(bytes: Uint8Array, rewrite: (xml: string) => string): Uint8Array<ArrayBuffer> {
  const unchanged = new Uint8Array(bytes);
  const zip = readZip(unchanged);
  if (!zip.ok) return unchanged;
  const entries = new Map(zip.entries);
  let changed = false;
  for (const [name, data] of entries) {
    if (!STORY_PART.test(name)) continue;
    const xml = new TextDecoder().decode(data);
    const next = rewrite(xml);
    if (next === xml) continue;
    entries.set(name, new TextEncoder().encode(next));
    changed = true;
  }
  return changed ? new Uint8Array(writeZip(entries)) : unchanged;
}

/** Lets every fill-in box be typed in, and keeps each answer exactly as it is typed. */
export function simplifyFormBoxes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  return rewriteParts(bytes, (xml) =>
    xml.replace(PAGE_BREAK_NOTE, '').replace(TEXT_INPUT, (tag, inner: string) => {
      const type = TYPE_TAG.exec(inner)?.[1] ?? '';
      const format = FORMAT_TAG.exec(inner)?.[1] ?? '';
      // Word fills in the other types itself, such as today's date
      const isTyped = ['', 'regular', 'number', 'date'].includes(type);
      if (!isTyped || (!format && type !== 'number' && type !== 'date')) return tag;
      const rest = inner.replace(TYPE_TAG, '').replace(FORMAT_TAG, '');
      return `<w:textInput ${ORIGINAL}="${type}|${format}">${rest}</w:textInput>`;
    })
  );
}

/** Puts back what simplifyFormBoxes took out, except in a box whose options were changed since. */
export function restoreFormBoxes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  return rewriteParts(bytes, (xml) =>
    xml.replace(PLAIN_TEXT_INPUT, (_tag, type: string, format: string, inner = '') => {
      if (TYPE_TAG.test(inner) || FORMAT_TAG.test(inner)) return `<w:textInput>${inner}</w:textInput>`;
      const typeTag = type && `<w:type w:val="${type}"/>`;
      const formatTag = format && `<w:format w:val="${format}"/>`;
      return `<w:textInput>${typeTag}${inner}${formatTag}</w:textInput>`;
    })
  );
}
