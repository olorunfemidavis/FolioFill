/**
 * Puts the caret at the end of a line when someone taps the empty space after it.
 * Chrome on Android puts it at the start instead, so new text would land in front of the old.
 */
export function fixCaretAfterTap(target: EventTarget, x: number, y: number) {
  const selection = window.getSelection();
  if (!(target instanceof Element) || !selection?.isCollapsed) return;

  const area = target.closest('.docx-table-cell, .docx-paragraph-fragment');
  if (!area?.closest('.docx-pages')) return;
  // The tapped line, or the last one above a tap in the space below the text
  const line = [...area.querySelectorAll<HTMLElement>('.docx-line')]
    .filter((l) => l.getBoundingClientRect().top <= y)
    .pop();
  if (!line || getComputedStyle(line).direction === 'rtl') return;

  const parts = [...line.children].filter((part) => !part.matches('.docx-paragraph-boundary'));
  const last = parts.at(-1);
  const text = last?.lastChild;
  // Form boxes and pictures handle their own taps
  if (!last?.matches('.layout-run-text') || !(text instanceof Text)) return;
  if (x <= last.getBoundingClientRect().right) return;

  // A wrapped line ends before its last space, as the position after it belongs to the next line
  const endsParagraph = line.querySelector('.docx-paragraph-boundary') !== null;
  const end = endsParagraph ? text.data.length : text.data.trimEnd().length;
  selection.collapse(text, end);
}
