import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

// Files pdf.js loads only for some PDFs: scan decoders, Asian character maps and stand-in fonts
const pdfjsRoot = path.resolve(__dirname, 'node_modules/pdfjs-dist');
const pdfjsVersion = JSON.parse(fs.readFileSync(path.join(pdfjsRoot, 'package.json'), 'utf8')).version;
const pdfjsBase = `/assets/pdfjs-${pdfjsVersion}/`;
const pdfjsFolders = ['wasm', 'cmaps', 'standard_fonts'];

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'pdfjs-files',
        configureServer(server) {
          server.middlewares.use(pdfjsBase, (req, res, next) => {
            const file = path.join(pdfjsRoot, decodeURIComponent((req.url ?? '').split('?')[0]));
            const allowed = pdfjsFolders.some((dir) => file.startsWith(path.join(pdfjsRoot, dir) + path.sep));
            if (!allowed || !fs.existsSync(file)) return next();
            if (file.endsWith('.wasm')) res.setHeader('Content-Type', 'application/wasm');
            if (file.endsWith('.js')) res.setHeader('Content-Type', 'text/javascript');
            fs.createReadStream(file).pipe(res);
          });
        },
        closeBundle(error?: Error): void {
          if (error) return;
          for (const dir of pdfjsFolders) {
            fs.cpSync(path.join(pdfjsRoot, dir), path.join(__dirname, 'dist', pdfjsBase, dir), {
              recursive: true,
              filter: (file) => !path.basename(file).startsWith('quickjs'),
            });
          }
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify: file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
