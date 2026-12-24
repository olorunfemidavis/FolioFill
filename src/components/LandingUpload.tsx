import React, { useRef, useState } from 'react';
import { FileUp, FileText, ClipboardList, FilePlus2, ArrowRight, ShieldCheck } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import type { SamplePdfKind } from '../utils/samplePdfs';

const STEPS = [
  {
    title: 'Open your PDF',
    text: 'Drop in a form, contract or scanned page. It opens on your device and is not uploaded.',
  },
  {
    title: 'Fill, write and sign',
    text: 'Complete form fields, type anywhere, add dates and checkmarks, highlight, draw, or place your signature.',
  },
  {
    title: 'Download the result',
    text: 'Save the finished PDF straight away, with no watermark and no account.',
  },
];

const QUESTIONS = [
  {
    q: 'Is FolioFill free?',
    a: 'Yes. Every tool is free, with no account, no watermark and no trial.',
  },
  {
    q: 'Are my PDFs uploaded anywhere?',
    a: 'No. Your PDF is opened, edited and saved inside your browser, so it never leaves your device.',
  },
  {
    q: 'Can I sign a PDF online without an account?',
    a: 'Yes. Draw your signature, type it or upload an image of it, then click the page to place it.',
  },
  {
    q: 'Can I fill in a PDF that is not a form?',
    a: 'Yes. Choose the Text tool and click anywhere on the page to type, including on scanned documents.',
  },
  {
    q: 'Does whiteout permanently remove text?',
    a: 'No. It covers the text, but the original stays in the file and can still be copied. Do not use it to hide private information.',
  },
  {
    q: 'Can I edit a password-protected PDF?',
    a: 'Not directly. Remove the password or editing restrictions first, then open the file here.',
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
        accept="application/pdf,.pdf"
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

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => onOpenSample('agreement')}
              className="hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Sample Contract
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => onOpenSample('intake')}
              className="hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Sample Form
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => onOpenSample('blank')}
              className="hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Blank Page
            </button>
            <a
              href="#how-it-works"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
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
            Open PDF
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
            <p className="text-base text-slate-600 leading-relaxed max-w-[52ch] mb-8">
              Type directly onto contracts and applications, fill existing form fields, stamp
              checkmarks, draw or type signatures, mask typos with whiteout, and export a clean
              PDF, with zero sign-up, zero watermarks, and zero server uploads.
            </p>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500 pt-6 border-t border-slate-200/90">
              <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                <ShieldCheck className="w-3.5 h-3.5 text-brand" />
                Runs 100% in your browser
              </span>
              <span aria-hidden="true">·</span>
              <span>No login required</span>
              <span aria-hidden="true">·</span>
              <span>No paid APIs or limits</span>
            </div>
          </div>

          {/* Right Primary Anchor: Tactile Dropzone Sheet */}
          <div className="lg:col-span-6 flex">
            <div
              role="button"
              tabIndex={0}
              aria-label="Upload PDF file by clicking or dragging and dropping"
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
                  ? 'Opening your PDF...'
                  : isDragging
                    ? 'Drop PDF to start editing'
                    : 'Drop a PDF here, or click to browse'}
              </h2>
              <p className="text-sm text-slate-500 max-w-sm mb-6">
                Supports fillable PDF forms, scanned documents, contracts, tax sheets, and multi-page
                files.
              </p>

              <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1D4ED8] text-white text-sm font-medium whitespace-nowrap">
                {isLoading ? 'Loading document...' : 'Choose PDF File'}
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
          </div>
        </section>

        {/* Instant Sample Documents Strip */}
        <section id="samples" className="border-t border-slate-200/90 pt-10">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-6">
            <h2 className="text-base font-semibold text-slate-900">
              Try instantly with a sample PDF
            </h2>
            <p className="text-xs text-slate-500">
              Generated locally in memory. Test typing, checkboxes, whiteout, and signing right away.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => onOpenSample('agreement')}
              className="group text-left bg-surface border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60"
            >
              <div className="flex items-center justify-between mb-3">
                <FileText className="w-5 h-5 text-slate-700 group-hover:text-brand transition-colors" />
                <span className="text-xs font-mono text-slate-400 tabular-nums">2 pages</span>
              </div>
              <div className="text-sm font-semibold text-slate-900 mb-1">
                Service Agreement
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Fillable contract fields, scope checkboxes, amendment lines, and dual signature
                blocks.
              </p>
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => onOpenSample('intake')}
              className="group text-left bg-surface border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60"
            >
              <div className="flex items-center justify-between mb-3">
                <ClipboardList className="w-5 h-5 text-slate-700 group-hover:text-brand transition-colors" />
                <span className="text-xs font-mono text-slate-400 tabular-nums">1 page</span>
              </div>
              <div className="text-sm font-semibold text-slate-900 mb-1">
                Vendor &amp; Tax Intake Form
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Structured W-9 style grid with interactive text boxes, classification checkboxes,
                and certification line.
              </p>
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => onOpenSample('blank')}
              className="group text-left bg-surface border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60"
            >
              <div className="flex items-center justify-between mb-3">
                <FilePlus2 className="w-5 h-5 text-slate-700 group-hover:text-brand transition-colors" />
                <span className="text-xs font-mono text-slate-400 tabular-nums">Letter</span>
              </div>
              <div className="text-sm font-semibold text-slate-900 mb-1">
                Blank Letter Sheet
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Start from an empty 8.5 × 11 in page to write notes, sketch diagrams, or assemble
                a quick signed memo.
              </p>
            </button>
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

        <section id="questions" className="border-t border-slate-200/90 pt-10">
          <h2 className="text-xl font-semibold text-slate-900 mb-6">Common questions</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-7">
            {QUESTIONS.map(({ q, a }) => (
              <div key={q}>
                <h3 className="text-sm font-semibold text-slate-900 mb-1.5">{q}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{a}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="w-full border-t border-slate-200/80 bg-surface/70">
        <div className="max-w-[1200px] mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>FolioFill · Client-side PDF filler &amp; editor</span>
          <span>Your files never leave this device.</span>
        </div>
      </footer>
    </div>
  );
};
