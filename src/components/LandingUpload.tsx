import React, { useEffect, useRef, useState } from 'react';
import { FileUp, ArrowRight } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import { ACCEPTED_FILES } from '../utils/fileKind';
import type { SamplePdfKind } from '../utils/samplePdfs';

const STEPS = [
  {
    title: 'Open your file',
    text: 'Drop in a PDF form, a scanned page or a Word document.',
  },
  {
    title: 'Fill, write and sign',
    text: 'Type anywhere on a PDF, tick boxes and add your signature. Or edit the text of a Word file.',
  },
  {
    title: 'Download the result',
    text: 'Save the finished PDF or Word file, with no watermark.',
  },
];

interface LandingUploadProps {
  onFileSelected: (file: File) => void;
  onOpenSample: (kind: SamplePdfKind) => void;
  isLoading: boolean;
  errorMessage: string | null;
}

export const LandingUpload: React.FC<LandingUploadProps> = ({
  onFileSelected,
  onOpenSample,
  isLoading,
  errorMessage,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showStoreLink, setShowStoreLink] = useState(false);

  // Only for browsers on Windows. The installed apps load this same page and do not need the link.
  useEffect(() => {
    setShowStoreLink(
      /Windows NT/.test(navigator.userAgent) && window.matchMedia('(display-mode: browser)').matches,
    );
  }, []);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    onFileSelected(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  return (
    <div className="min-h-screen flex flex-col bg-app text-slate-900">
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_FILES}
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Top Bar Contract: Brand, quiet text links, one primary action */}
      <header className="w-full bg-surface border-b border-slate-200/90">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => e.preventDefault()}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            FolioFill
          </a>

          <nav className="hidden sm:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#how-it-works" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              How it works
            </a>
            <a href="/questions.html" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Questions
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle />
          <button
            type="button"
            disabled={isLoading}
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] active:scale-[0.99] rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60"
          >
            Open file
          </button>
          </div>
        </div>
      </header>

      {/* Main Focal Workspace */}
      <main id="top" className="flex-1 w-full max-w-[1200px] mx-auto px-6 py-14 lg:py-20 flex flex-col justify-between gap-16">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Left Editorial Pitch */}
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-medium text-brand mb-3">
              Free online PDF editor
            </p>
            <h1
              className="text-4xl sm:text-[2.75rem] font-bold tracking-tight text-slate-900 leading-[1.12] mb-5"
              style={{ textWrap: 'balance' }}
            >
              Edit, fill and sign PDFs in your browser.
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-[52ch]">
              Edit Word documents too. Free, with no account. Your files stay on your device.
            </p>
          </div>

          {/* Right Primary Anchor: Tactile Dropzone Sheet */}
          <div className="lg:col-span-6 flex flex-col">
            <div
              role="button"
              tabIndex={0}
              aria-label="Open a PDF or Word file by clicking or dragging and dropping"
              onClick={() => !isLoading && fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !isLoading) {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`w-full min-h-[340px] rounded-xl bg-surface border-2 border-dashed transition-all duration-150 flex flex-col items-center justify-center p-10 text-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                isDragging
                  ? 'border-brand bg-blue-50/50 scale-[1.005]'
                  : 'border-slate-300 hover:border-slate-400 hover:bg-slate-50/40'
              }`}
              style={{
                boxShadow:
                  '0 1px 2px rgba(15, 23, 42, 0.04), 0 10px 28px -8px rgba(15, 23, 42, 0.07)',
              }}
            >
              <div
                className={`w-14 h-14 rounded-xl flex items-center justify-center mb-5 transition-colors ${
                  isDragging
                    ? 'bg-[#1D4ED8] text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                <FileUp className="w-6 h-6" />
              </div>

              <h2 className="text-lg font-semibold text-slate-900 mb-2">
                {isLoading
                  ? 'Opening your file...'
                  : isDragging
                    ? 'Drop it to start editing'
                    : 'Drop a PDF or Word file here, or click to browse'}
              </h2>
              <p className="text-sm text-slate-500 max-w-sm mb-6">
                Works with .pdf and .docx files.
              </p>

              <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1D4ED8] text-white text-sm font-medium whitespace-nowrap">
                {isLoading ? 'Loading document...' : 'Choose File'}
                {!isLoading && <ArrowRight className="w-4 h-4" />}
              </span>

              {errorMessage && (
                <p
                  role="alert"
                  className="mt-5 text-sm font-medium text-red-600 max-w-md"
                >
                  {errorMessage}
                </p>
              )}
            </div>
            <p className="mt-4 text-sm text-slate-500 text-center">
              No file to hand?{' '}
              <button
                type="button"
                disabled={isLoading}
                onClick={() => onOpenSample('agreement')}
                className="font-medium text-brand hover:underline cursor-pointer disabled:opacity-60"
              >
                Try a sample
              </button>{' '}
              or{' '}
              <button
                type="button"
                disabled={isLoading}
                onClick={() => onOpenSample('blank')}
                className="font-medium text-brand hover:underline cursor-pointer disabled:opacity-60"
              >
                start with a blank page
              </button>
              .
            </p>
          </div>
        </section>

        <section id="how-it-works" className="border-t border-slate-200/90 pt-10">
          <h2 className="text-xl font-semibold text-slate-900 mb-6">How to fill and sign a PDF</h2>
          <ol className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {STEPS.map((step, i) => (
              <li key={step.title}>
                <h3 className="text-sm font-semibold text-slate-900 mb-1.5">
                  {i + 1}. {step.title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="w-full border-t border-slate-200/80 bg-surface/70">
        <div className="max-w-[1200px] mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>
            Made by{' '}
            <a
              href="https://olorunfemidavis.com/"
              className="font-medium text-slate-700 hover:text-brand hover:underline"
            >
              Olorunfemi Davis
            </a>
            {' · '}
            <a
              href="https://github.com/olorunfemidavis/FolioFill"
              target="_blank"
              rel="noopener"
              aria-label="View source on GitHub"
              className="font-medium text-slate-700 hover:text-brand hover:underline"
            >
              GitHub
            </a>
            {' · '}
            <a href="/questions.html" className="font-medium text-slate-700 hover:text-brand hover:underline">
              Questions
            </a>
            {' · '}
            <a href="/privacy.html" className="font-medium text-slate-700 hover:text-brand hover:underline">
              Privacy
            </a>
            {showStoreLink && (
              <>
                {' · '}
                <a
                  href="https://apps.microsoft.com/detail/9NJX5F152LZ0"
                  target="_blank"
                  rel="noopener"
                  className="font-medium text-slate-700 hover:text-brand hover:underline"
                >
                  Microsoft Store
                </a>
              </>
            )}
          </span>
        </div>
      </footer>
    </div>
  );
};
