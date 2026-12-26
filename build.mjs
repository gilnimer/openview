// Builds what a browser loads: the database, the React frame, and the example page.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as esbuild from 'esbuild';

const at = (...p) => path.join(import.meta.dirname, ...p);
const common = { bundle: true, minify: true, target: 'es2022', platform: 'browser', legalComments: 'none', logLevel: 'error' };
const engine = at('packages/engine/dist'), react = at('packages/react/dist'), page = at('apps/page/dist');
for (const d of [engine, react, page]) fs.mkdirSync(d, { recursive: true });

const duck = path.dirname(createRequire(at('packages/engine/package.json')).resolve('@duckdb/duckdb-wasm'));
fs.copyFileSync(path.join(duck, 'duckdb-base.wasm'), path.join(engine, 'duckdb.wasm'));
fs.copyFileSync(at('packages/engine/vendor/json.duckdb_extension.wasm'), path.join(engine, 'json.wasm'));
fs.writeFileSync(path.join(engine, 'worker.js'), fs.readFileSync(at('packages/engine/src/worker-guard.js'), 'utf8')
  + fs.readFileSync(path.join(duck, 'duckdb-browser-base.worker.js'), 'utf8').replace(/\n\/\/# sourceMappingURL=.*/, ''));

const frame = await esbuild.build({ ...common, entryPoints: [at('packages/react/src/frame.tsx')], format: 'iife', write: false, define: { 'process.env.NODE_ENV': '"production"' } });
fs.writeFileSync(path.join(react, 'framework.js'), `export const react = ${JSON.stringify({ name: '@openview/react', modules: ['@openview/react', 'react', 'react/jsx-runtime'], jsx: 'react', script: frame.outputFiles[0].text })};\n`);
fs.writeFileSync(path.join(react, 'framework.d.ts'), `import type { Framework } from '../../engine/src/types.ts';\nexport declare const react: Framework;\n`);

await esbuild.build({ ...common, entryPoints: [at('apps/page/src/page.ts')], format: 'esm', outfile: path.join(page, 'page.js') });
for (const f of ['worker.js', 'duckdb.wasm', 'json.wasm']) fs.copyFileSync(path.join(engine, f), path.join(page, f));
fs.copyFileSync(at('apps/page/src/index.html'), path.join(page, 'index.html'));
