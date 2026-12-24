// Writes the landing page into dist/index.html, so search engines and link previews
// can read it without running JavaScript. React replaces it when the app starts.
import { readFile, writeFile } from 'node:fs/promises';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const EMPTY_ROOT = '<div id="root"></div>';
const file = new URL('../dist/index.html', import.meta.url);

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const { LandingUpload } = await vite.ssrLoadModule('/src/components/LandingUpload.tsx');
  const markup = renderToStaticMarkup(
    createElement(LandingUpload, {
      onFileSelected() {},
      onOpenSample() {},
      isLoading: false,
      errorMessage: null,
    })
  );
  const html = await readFile(file, 'utf8');
  if (!html.includes(EMPTY_ROOT)) throw new Error('Empty root element not found in dist/index.html');
  await writeFile(file, html.replace(EMPTY_ROOT, () => `<div id="root">${markup}</div>`));
  console.log('Prerendered the landing page');
} finally {
  await vite.close();
}
