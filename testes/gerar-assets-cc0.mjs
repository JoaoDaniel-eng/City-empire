// Gera src/three/assets-cc0-data.js com os GLB selecionados do pacote
// CC0 "Bowling Alley and Pool Hall" em base64 (arquivo único offline).
// Uso: node testes/gerar-assets-cc0.mjs
// Origem/licença: assets-cc0/bowling-pool-hall/ORIGEM-E-LICENCA.md
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'assets-cc0/bowling-pool-hall/modelos');
const SELECTED = {
  'pool-table': 'bowling-alley-and-pool-hall-pool-table-1e7397c5.glb',
  'pool-balls-racked': 'bowling-alley-and-pool-hall-pool-balls-racked-9d23c69a.glb',
  'triangle-rack': 'bowling-alley-and-pool-hall-triangle-rack-ba249df8.glb',
  'cue-rack-wall': 'bowling-alley-and-pool-hall-cue-rack-wall-62b104ec.glb',
  'pool-cue': 'bowling-alley-and-pool-hall-pool-cue-03fdec43.glb',
  'chalk-cube': 'bowling-alley-and-pool-hall-chalk-cube-4e2cd4ca.glb',
  'scoreboard-slate': 'bowling-alley-and-pool-hall-scoreboard-slate-daf22010.glb',
  'dartboard-cabinet-open': 'bowling-alley-and-pool-hall-dartboard-cabinet-open-fa1b41a0.glb',
  'oche-line': 'bowling-alley-and-pool-hall-oche-line-88123955.glb',
  'high-table': 'bowling-alley-and-pool-hall-high-table-bfa5bc35.glb',
  'bar-stool': 'bowling-alley-and-pool-hall-bar-stool-fbffb1b6.glb',
  'arcade-cabinet': 'bowling-alley-and-pool-hall-arcade-cabinet-bff3a400.glb',
  'jukebox': 'bowling-alley-and-pool-hall-jukebox-15ed8fab.glb',
  'vending-machine': 'bowling-alley-and-pool-hall-vending-machine-d892b716.glb',
  'bar-counter-section': 'bowling-alley-and-pool-hall-bar-counter-section-42b3060a.glb',
  'neon-wall-sign': 'bowling-alley-and-pool-hall-neon-wall-sign-c0d20cba.glb',
  'carpet-floor-module': 'bowling-alley-and-pool-hall-carpet-floor-module-6fd93cda.glb',
  'wall-panel-module': 'bowling-alley-and-pool-hall-wall-panel-module-2473be30.glb',
  'bench-seating-run': 'bowling-alley-and-pool-hall-bench-seating-run-cb58ccd2.glb',
  'ceiling-light-bar': 'bowling-alley-and-pool-hall-ceiling-light-bar-7e990452.glb',
};

let total = 0;
const entries = [];
for (const [name, file] of Object.entries(SELECTED)) {
  const buf = fs.readFileSync(path.join(dir, file));
  if (buf.subarray(0, 4).toString() !== 'glTF') throw new Error(file + ' não é GLB');
  total += buf.length;
  entries.push(`  ${JSON.stringify(name)}: ${JSON.stringify(buf.toString('base64'))},`);
  console.log(name, buf.length);
}
const out = `// GERADO por testes/gerar-assets-cc0.mjs — não editar à mão.
// Modelos originais do pacote "Bowling Alley and Pool Hall"
// (https://3dassets.dev/packs/bowling-alley-and-pool-hall), licença
// CC0 1.0 Universal, sem atribuição exigida. ${Object.keys(SELECTED).length} peças,
// ${total} bytes de GLB em base64 para o arquivo único funcionar offline.
// Registro completo: assets-cc0/bowling-pool-hall/ORIGEM-E-LICENCA.md
export const CC0_GLB_BASE64 = {
${entries.join('\n')}
};
export const CC0_TOTAL_BYTES = ${total};
`;
fs.writeFileSync(path.join(root, 'src/three/assets-cc0-data.js'), out);
console.log('total GLB bytes:', total, 'base64 chars:', Math.ceil(total / 3) * 4);
