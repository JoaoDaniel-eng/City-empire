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
  'src/core/intel.js',
  'src/core/world.js',
  'src/core/space.js',
  'src/core/cosmos.js',
  'src/core/civilizations.js',
  'src/core/ecosystems.js',
  'src/core/human.js',
  'src/core/future.js',
  'src/core/universe.js',
  'src/core/expansion.js',
  'src/core/postplanetary.js',
  'src/core/megastructures.js',
  'src/core/phenomena.js',
  'src/core/governance.js',
  'src/core/regions25.js',
  'src/core/deeptime26.js',
  'src/core/autonomy27.js',
  'src/core/universal28.js',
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

// Fase 7 (PWA): manifest + service worker na raiz p/ hospedagem estática,
// a partir das fontes em public/ com a versão carimbada (cache versionado).
// O servidor também serve os mesmos arquivos de public/ com a versão do
// backend; o arquivo único city-empire.html não depende de nenhum deles.
const { version } = JSON.parse(read('package.json'));
writeFileSync(join(root, 'manifest.webmanifest'), read('public/manifest.webmanifest'));
writeFileSync(join(root, 'sw.js'),
  read('public/sw.js').replaceAll('__CE_VERSION__', version));
console.log(`OK: manifest.webmanifest + sw.js (cache city-empire-shell-${version})`);
