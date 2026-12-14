// Gera city-empire.html (arquivo único) e index.html a partir dos módulos em src/.
// Os módulos usam import/export para testes com node:test; aqui eles são
// concatenados removendo import/export (mesmo código, sem bundler externo).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

function stripModule(code) {
  return code
    .replace(/^import[\s\S]*?from\s+'[^']+';\s*$/gm, '')
    .replace(/^export\s+(const|function|let|class)/gm, '$1')
    .replace(/^export\s*\{[^}]*\};?\s*$/gm, '');
}

const js = [
  'src/data/buildings.js',
  'src/data/i18n.js',
  'src/core/sim.js',
  'src/core/online.js',
  'src/ui/render.js',
  'src/ui/app.js',
  'src/ui/online-ui.js',
].map((p) => `// ===== ${p} =====\n` + stripModule(read(p))).join('\n');

const html = read('src/index.template.html')
  .replace('/*__CSS__*/', () => read('src/ui/styles.css'))
  .replace('/*__JS__*/', () => js);

writeFileSync(join(root, 'city-empire.html'), html);
writeFileSync(join(root, 'index.html'), html);
console.log(`OK: city-empire.html + index.html (${(html.length / 1024).toFixed(1)} KB)`);
