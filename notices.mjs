// The licences of the code of others that is inside something we publish.
import fs from 'node:fs';
import path from 'node:path';

const at = (...p) => path.join(import.meta.dirname, ...p);
/** The packages that esbuild put into its output. */
export const inside = (...results) => [...new Set(results.flatMap(r => Object.keys(r.metafile.inputs)).flatMap(f => f.match(/node_modules\/((?:@[^/]+\/)?[^/]+)\/(?!.*node_modules)/)?.[1] ?? []))].sort();
const vendor = at('packages/engine/vendor');
export function notices(names, helm = false) {
  // with DuckDB come its parts, one for each format that it keeps apart
  const parts = names.includes('@duckdb/duckdb-wasm') ? fs.readdirSync(vendor).filter(f => f.endsWith('.LICENSE') && f !== 'duckdb.LICENSE').map(f => `\n${'='.repeat(80)}\n${f.replace('.LICENSE', '')}, a part of DuckDB (MIT)\n\n${fs.readFileSync(path.join(vendor, f), 'utf8').trim()}\n`).join('') : '';
  return 'Open View contains code of these projects.\n' + names.map(name => {
    const dir = at('node_modules', name), { version, license } = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    // the package of DuckDB comes without its licence
    const files = name === '@duckdb/duckdb-wasm' ? [at('packages/engine/vendor/duckdb.LICENSE')] : fs.readdirSync(dir).filter(f => /licen[cs]e|notice/i.test(f)).map(f => path.join(dir, f));
    if (!files.length) throw new Error(`${name} has no licence file`);
    return `\n${'='.repeat(80)}\n${name} ${version} (${license})\n\n${files.map(f => fs.readFileSync(f, 'utf8').trim()).join('\n\n')}\n`;
  }).join('') + parts + (helm ? `\n${'='.repeat(80)}\nHelm and Kustomize, with what they are made of\n\n${fs.readFileSync(at('packages/kubernetes/vendor/render.LICENSE'), 'utf8')}` : '');
}
