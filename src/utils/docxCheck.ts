import { openHeadlessDocument } from '@docx-editor.dev/core/store';

/** Reads the file the way the Word editor does, so a damaged one is found before it is shown. */
export function canOpenDocx(bytes: Uint8Array): boolean {
  try {
    return openHeadlessDocument(bytes).ok;
  } catch (err) {
    console.error(err);
    return false;
  }
}
