import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'source', 'dist');
if (!existsSync(dist)) {
  console.error('source/dist not found. Run "cd source && npm install && npm run build" first.');
  process.exit(1);
}
const assets = join(dist, 'assets');
const jsFile = readdirSync(assets).find((f) => /^index-.*\.js$/.test(f));
const cssFile = readdirSync(assets).find((f) => /^index-.*\.css$/.test(f));
if (!jsFile || !cssFile) {
  console.error('Could not find built JS/CSS assets in source/dist/assets.');
  process.exit(1);
}
const js = readFileSync(join(assets, jsFile), 'utf8');
const css = readFileSync(join(assets, cssFile), 'utf8');
let html = readFileSync(join(dist, 'index.html'), 'utf8');
html = html.replace(/<script type="module" crossorigin src="\/assets\/index-[^"]+\.js"><\/script>/, () => `<script type="module">\n${js}\n</script>`);
html = html.replace(/<link rel="stylesheet" crossorigin href="\/assets\/index-[^"]+\.css">/, () => `<style>\n${css}\n</style>`);
if (html.includes('/assets/')) {
  console.error('Asset inlining failed; /assets/ reference still present.');
  process.exit(1);
}
writeFileSync(join(root, 'index.html'), html);
console.log('Wrote combined single-file build to index.html (' + Buffer.byteLength(html) + ' bytes)');
