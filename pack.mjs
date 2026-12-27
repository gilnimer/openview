// Makes what npm gets: dist/npm/<package>, with JavaScript and types in place of the TypeScript here.   node pack.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';
import { inside, notices } from './notices.mjs';

const at = (...p) => path.join(import.meta.dirname, ...p), json = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const { version } = json(at('package.json')), out = at('dist/npm'), types = at('dist/types');
/** In the order to publish: a package comes after the ones it needs. */
export const PACKAGES = ['engine', 'react', 'markdown', 'files', 'duckdb', 'terraform', 'kubernetes', 'code', 'dreamteamer', 'pane'];

export async function pack() {
  if (!version) throw new Error('package.json has no version');
  for (const d of [out, types]) fs.rmSync(d, { recursive: true, force: true });
  execFileSync(process.execPath, [at('node_modules/typescript/bin/tsc'), '-p', at('tsconfig.json'), '--noEmit', 'false', '--declaration', '--emitDeclarationOnly', '--rootDir', at('.'), '--outDir', types], { stdio: 'inherit' });
  for (const name of PACKAGES) {
    const from = at('packages', name), to = path.join(out, name), p = json(path.join(from, 'package.json'));
    fs.mkdirSync(to, { recursive: true });
    const code = Object.entries(p.exports).filter(([, f]) => f.startsWith('./src/')), stem = f => path.basename(f).replace(/\.tsx?$/, '');
    const built = await esbuild.build({ entryPoints: code.map(([, f]) => path.join(from, f)), outdir: to, bundle: true, splitting: true, format: 'esm', target: 'es2022', platform: name === 'dreamteamer' ? 'node' : 'browser', jsx: 'automatic', legalComments: 'none', logLevel: 'error', metafile: true,
      external: ['@openview/*', ...Object.keys(p.dependencies ?? {}).flatMap(d => [d, d + '/*'])] });
    const theirs = inside(built);
    for (const f of fs.globSync('**/*.d.ts', { cwd: path.join(types, 'packages', name, 'src') })) fs.writeFileSync(path.join(to, f), fs.readFileSync(path.join(types, 'packages', name, 'src', f), 'utf8').replace(/(['"])(\.[^'"]*)\.tsx?\1/g, '$1$2.js$1'));
    const exports = Object.fromEntries(code.map(([k, f]) => [k, { types: `./${stem(f)}.d.ts`, default: `./${stem(f)}.js` }]));

    // what is not TypeScript
    const copy = f => fs.copyFileSync(path.join(from, 'dist', f), path.join(to, f));
    if (name === 'engine') for (const f of fs.readdirSync(path.join(from, 'dist')).filter(f => f === 'worker.js' || f.endsWith('.wasm'))) { copy(f); exports['./' + f] = './' + f; }
    if (name === 'kubernetes') for (const f of ['kubernetes.js', 'kubernetes.wasm.gz']) { copy(f); exports['./' + f] = './' + f; }
    if (name === 'react') { copy('framework.js'); copy('framework.d.ts'); exports['./framework'] = { types: './framework.d.ts', default: './framework.js' }; theirs.push('react', 'react-dom', 'scheduler'); }
    if (name === 'dreamteamer') copy('openview-dreamteamer.mjs');
    if (theirs.length) fs.writeFileSync(path.join(to, 'THIRD-PARTY.txt'), notices(theirs, name === 'kubernetes'));
    fs.copyFileSync(at('LICENSE'), path.join(to, 'LICENSE'));
    for (const f of ['README.md', 'AGENTS.md']) if (fs.existsSync(path.join(from, f))) fs.copyFileSync(path.join(from, f), path.join(to, f));

    // all the packages have one version, and work with each other only in that version
    const needs = Object.fromEntries(Object.entries(p.dependencies ?? {}).map(([k, v]) => [k, k.startsWith('@openview/') ? version : v]));
    const speaks = !needs['@openview/engine'] && fs.globSync('*.d.ts', { cwd: to }).some(f => fs.readFileSync(path.join(to, f), 'utf8').includes('@openview/engine'));
    fs.writeFileSync(path.join(to, 'package.json'), JSON.stringify({
      name: p.name, version, description: p.description, keywords: ['openview', 'view', name], license: p.license, author: 'Gil Nimer',
      homepage: 'https://github.com/gilnimer/openview#readme', bugs: 'https://github.com/gilnimer/openview/issues', repository: { type: 'git', url: 'git+https://github.com/gilnimer/openview.git', directory: 'packages/' + name },
      type: 'module', sideEffects: false, exports, ...(p.bin && { bin: { 'openview-dreamteamer': 'openview-dreamteamer.mjs' } }), ...(Object.keys(needs).length && { dependencies: needs }),
      // only its types: software that runs readers and writers has the engine already
      ...(speaks && name !== 'engine' && { peerDependencies: { '@openview/engine': version }, peerDependenciesMeta: { '@openview/engine': { optional: true } } }),
      publishConfig: { access: 'public' },
    }, null, 2) + '\n');
  }
  fs.rmSync(types, { recursive: true });
}
if (import.meta.main) { await pack(); console.log(`dist/npm: ${PACKAGES.map(p => `@openview/${p}`).join(', ')} ${version}`); }
