// The licences of the code of others that is inside something we publish.
import fs from 'node:fs';
import path from 'node:path';

const at = (...p) => path.join(import.meta.dirname, ...p);
/** The packages that esbuild put into its output. */
export const inside = (...results) => [...new Set(results.flatMap(r => Object.keys(r.metafile.inputs)).flatMap(f => f.match(/node_modules\/((?:@[^/]+\/)?[^/]+)\/(?!.*node_modules)/)?.[1] ?? []))].sort();
export function notices(names) {
  return 'Open View contains code of these projects.\n' + names.map(name => {
    const dir = at('node_modules', name), { version, license } = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    // the package of DuckDB comes without its licence
    const files = name === '@duckdb/duckdb-wasm' ? [at('packages/engine/vendor/duckdb.LICENSE')] : fs.readdirSync(dir).filter(f => /licen[cs]e|notice/i.test(f)).map(f => path.join(dir, f));
    if (!files.length) throw new Error(`${name} has no licence file`);
    return `\n${'='.repeat(80)}\n${name} ${version} (${license})\n\n${files.map(f => fs.readFileSync(f, 'utf8').trim()).join('\n\n')}\n`;
  }).join('');
}
