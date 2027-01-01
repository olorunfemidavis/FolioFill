// Writes dist/sw.js, which keeps the built files on the device so the app works offline.
// The cache name changes whenever a file does, so each release replaces the last one.
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';

const dist = new URL('../dist/', import.meta.url);
const KEEP = /^(assets\/[^/]+\.(js|mjs|css|woff2|wasm)|assets\/pdfjs-[^/]+\/(wasm\/.+\.wasm|standard_fonts\/.+\.(pfb|ttf))|icons\/icon-(256|512)\.png|icon-192\.png|favicon\.ico|manifest\.webmanifest|(privacy|questions)\.html|index\.html)$/;

const names = (await readdir(dist, { recursive: true }))
  .map((name) => name.replaceAll('\\', '/'))
  .filter((name) => KEEP.test(name))
  .sort();

const hash = createHash('sha256');
for (const name of names) hash.update(name).update(await readFile(new URL(name, dist)));

const files = names.map((name) => (name === 'index.html' ? '/' : `/${name}`));
if (!files.includes('/')) throw new Error('dist/index.html not found');

const source = await readFile(new URL('./sw.template.js', import.meta.url), 'utf8');
await writeFile(
  new URL('sw.js', dist),
  source
    .replace("'__CACHE__'", () => JSON.stringify(`foliofill-${hash.digest('hex').slice(0, 12)}`))
    .replace("['__FILES__']", () => JSON.stringify(files, null, 2))
);
console.log(`Service worker keeps ${files.length} files`);
