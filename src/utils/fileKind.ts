export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** What the file pickers offer */
export const ACCEPTED_FILES = `application/pdf,.pdf,${DOCX_MIME},.docx`;

/** Works out what a file is from its name first, as some systems give Word files no type. */
export function getFileKind(file: File): 'pdf' | 'docx' | 'doc' | null {
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf')) return 'pdf';
  if (name.endsWith('.docx')) return 'docx';
  if (name.endsWith('.doc')) return 'doc';
  if (file.type === DOCX_MIME) return 'docx';
  if (file.type === 'application/msword') return 'doc';
  // A file with no type may still be a PDF, so let the PDF reader decide
  return !file.type || file.type === 'application/pdf' ? 'pdf' : null;
}

/** Word wraps password-protected files in the same container as old .doc files. */
export function isProtectedOrOldWord(bytes: Uint8Array): boolean {
  return [0xd0, 0xcf, 0x11, 0xe0].every((b, i) => bytes[i] === b);
}

export function downloadBytes(bytes: BlobPart, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
