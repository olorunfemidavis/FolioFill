import React, { useEffect, useRef, useState } from 'react';
import { Download, FolderOpen, Loader2 } from 'lucide-react';
import { packagedFonts } from '@docx-editor.dev/fonts';
import { DocxEditor, useFonts, type DocxEditorRef } from '@docx-editor.dev/react';
import '@docx-editor.dev/core/styles/editor.css';
import './WordEditor.css';
import { FIT_PAGE, PhoneZoom } from './PhoneZoom';
import { ThemeToggle } from './ThemeToggle';
import { DOCX_MIME, downloadBytes } from '../utils/fileKind';
import { restoreFormBoxes, simplifyFormBoxes } from '../utils/formBoxes';
import { fixCaretAfterTap } from '../utils/tapCaret';

interface WordEditorProps {
  bytes: Uint8Array;
  name: string;
  onRename: (name: string) => void;
  onClose: () => void;
  onOpenFile: () => void;
  onEdited: () => void;
  onDownloaded: (filename: string) => void;
  onError: (message: string) => void;
}

/** Follows the theme that ThemeToggle sets on the page */
function useIsDark(): boolean {
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => setIsDark(root.classList.contains('dark')));
    observer.observe(root, { attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);
  return isDark;
}

// The height covers phones held sideways
const PHONE_SCREEN = '(max-width: 767px), (max-height: 500px)';

function useIsPhone(): boolean {
  const [isPhone, setIsPhone] = useState(() => window.matchMedia(PHONE_SCREEN).matches);
  useEffect(() => {
    const query = window.matchMedia(PHONE_SCREEN);
    const update = () => setIsPhone(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return isPhone;
}

/** Edits a Word document and saves it as .docx. Loaded only when a Word file is opened. */
export default function WordEditor({
  bytes,
  name,
  onRename,
  onClose,
  onOpenFile,
  onEdited,
  onDownloaded,
  onError,
}: WordEditorProps) {
  const editorRef = useRef<DocxEditorRef>(null);
  const isTouchRef = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const isDark = useIsDark();
  const isPhone = useIsPhone();
  const [editorBytes] = useState(() => simplifyFormBoxes(bytes));
  // Only the fonts shipped with the app. Do not add googleFonts(): it contacts Google
  const fonts = useFonts(packagedFonts());

  const handleDownload = async () => {
    if (isSaving || !isReady) return;
    setIsSaving(true);
    try {
      const saved = await editorRef.current?.save();
      if (!saved) throw new Error('The Word editor returned no file');
      const filename = `${name.trim() || 'document'}-edited.docx`;
      downloadBytes(restoreFormBoxes(new Uint8Array(saved)), filename, DOCX_MIME);
      onDownloaded(filename);
    } catch (err) {
      console.error(err);
      onError('Could not save the Word file. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <header className="shrink-0 bg-surface border-b border-slate-200/90 px-3 sm:px-4 h-14 flex items-center justify-between gap-3 z-30">
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="text-base font-bold tracking-tight text-slate-900 hover:text-brand transition-colors cursor-pointer whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
            title="Return to upload screen"
          >
            FolioFill
          </button>
          <span className="text-slate-300 select-none hidden sm:inline" aria-hidden="true">
            /
          </span>
          <div className="hidden sm:flex items-center min-w-0 max-w-[320px]">
            <input
              type="text"
              aria-label="Document filename"
              value={name}
              onChange={(e) => onRename(e.target.value)}
              className="w-full text-xs font-medium text-slate-700 bg-transparent hover:bg-slate-100 focus:bg-slate-100 px-2 py-1 rounded outline-none truncate"
            />
            <span className="text-xs text-slate-400 shrink-0">.docx</span>
          </div>
          <button
            type="button"
            onClick={onOpenFile}
            title="Open another file"
            aria-label="Open another file"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <FolderOpen className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <ThemeToggle />
          <button
            type="button"
            disabled={isSaving || !isReady}
            onClick={handleDownload}
            aria-label="Download Word file"
            className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] active:scale-[0.99] text-white text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-70"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            <span>
              {isSaving ? 'Saving...' : 'Download'}
              {!isSaving && <span className="hidden sm:inline"> Word</span>}
            </span>
          </button>
        </div>
      </header>

      <div
        className="flex-1 min-h-0"
        onPointerDownCapture={(e) => {
          isTouchRef.current = e.pointerType === 'touch';
        }}
        onClickCapture={(e) => {
          if (isTouchRef.current) fixCaretAfterTap(e.target, e.clientX, e.clientY);
        }}
      >
        <DocxEditor
          ref={editorRef}
          document={editorBytes}
          fonts={fonts}
          mode="edit"
          rulers={!isPhone}
          navigation={!isPhone}
          zoomMode={isPhone ? FIT_PAGE : 'auto'}
          colorMode={isDark ? 'dark' : 'light'}
          menu={{
            onOpen: onOpenFile,
            onSave: handleDownload,
            // Leaves out Export, Print and Review, which need a server or a paid add-on
            preset: false,
            children: (
              <>
                <DocxEditor.Menu.File preset={false}>
                  <DocxEditor.Menu.Open />
                  <DocxEditor.Menu.Save />
                  <DocxEditor.Menu.Separator />
                  <DocxEditor.Menu.PageSetup />
                </DocxEditor.Menu.File>
                <DocxEditor.Menu.Format />
                <DocxEditor.Menu.Insert />
              </>
            ),
          }}
          onReady={() => setIsReady(true)}
          onChange={(change) => {
            // Opening the document also reports a change, with a source
            if (!change.source) onEdited();
          }}
        >
          {isPhone && <PhoneZoom />}
        </DocxEditor>
      </div>
    </>
  );
}
