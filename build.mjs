// Builds what a browser loads (the database, the React frame, the example page), and the extensions for VS Code and Chrome.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as esbuild from 'esbuild';
import { inside, notices } from './notices.mjs';

const at = (...p) => path.join(import.meta.dirname, ...p);
const common = { bundle: true, minify: true, target: 'es2022', platform: 'browser', legalComments: 'none', logLevel: 'error', metafile: true };
const engine = at('packages/engine/dist'), react = at('packages/react/dist'), page = at('apps/page/dist'), vscode = at('apps/vscode/dist'), chrome = at('apps/chrome/dist'), dreamteamer = at('packages/dreamteamer/dist');
const kubernetes = at('packages/kubernetes/dist'), helm = at('packages/kubernetes/vendor');
for (const d of [kubernetes, engine, react, page, vscode, chrome, dreamteamer]) fs.mkdirSync(d, { recursive: true });

const duck = path.dirname(createRequire(at('packages/engine/package.json')).resolve('@duckdb/duckdb-wasm'));
fs.copyFileSync(path.join(duck, 'duckdb-base.wasm'), path.join(engine, 'duckdb.wasm'));
const parts = fs.readdirSync(at('packages/engine/vendor')).filter(f => f.endsWith('.duckdb_extension.wasm')).map(f => f.replace('.duckdb_extension', ''));   // json.wasm, excel.wasm …
for (const p of parts) fs.copyFileSync(at('packages/engine/vendor', p.replace('.wasm', '.duckdb_extension.wasm')), path.join(engine, p));
fs.writeFileSync(path.join(engine, 'worker.js'), fs.readFileSync(at('packages/engine/src/worker-guard.js'), 'utf8')
  + fs.readFileSync(path.join(duck, 'duckdb-browser-base.worker.js'), 'utf8').replace(/\n\/\/# sourceMappingURL=.*/, ''));

// Helm and Kustomize, for the reader of Kubernetes: Go's own script, then the worker
fs.writeFileSync(path.join(kubernetes, 'kubernetes.js'), fs.readFileSync(path.join(helm, 'wasm_exec.js'), 'utf8') + fs.readFileSync(at('packages/kubernetes/src/worker.js'), 'utf8'));
fs.copyFileSync(path.join(helm, 'render.wasm.gz'), path.join(kubernetes, 'kubernetes.wasm.gz'));

const frame = await esbuild.build({ ...common, entryPoints: [at('packages/react/src/frame.tsx')], format: 'iife', write: false, define: { 'process.env.NODE_ENV': '"production"' } });
fs.writeFileSync(path.join(react, 'framework.js'), `export const react = ${JSON.stringify({ name: '@openview/react', modules: ['@openview/react', 'react', 'react/jsx-runtime'], jsx: 'react', script: frame.outputFiles[0].text })};\n`);
fs.writeFileSync(path.join(react, 'framework.d.ts'), `import type { Framework } from '@openview/engine';\nexport declare const react: Framework;\n`);

const app = (from, names, to, more = {}) => esbuild.build({ ...common, entryPoints: names.map(n => at(from, n + '.ts')), format: 'esm', outdir: to, ...more });
const built = await Promise.all([
  app('apps/page/src', ['page'], page),
  app('apps/vscode/src', ['inside'], vscode, { format: 'iife' }),
  app('apps/vscode/src', ['extension'], vscode, { platform: 'node', format: 'cjs', external: ['vscode'], outExtension: { '.js': '.cjs' } }),
  esbuild.build({ ...common, entryPoints: [at('packages/dreamteamer/src/cli.ts')], platform: 'node', format: 'esm', outfile: path.join(dreamteamer, 'openview-dreamteamer.mjs'), banner: { js: '#!/usr/bin/env node' } }),
  // classic scripts: a closed page of an extension has no address, so it cannot load a module
  app('apps/chrome/src', ['content', 'background', 'inside'], chrome, { format: 'iife' }),
  app('apps/chrome/src', ['view', 'options'], chrome),
]);
for (const to of [page, vscode, chrome]) for (const f of ['worker.js', 'duckdb.wasm', ...parts]) fs.copyFileSync(path.join(engine, f), path.join(to, f));
for (const to of [page, vscode, chrome]) for (const f of ['kubernetes.js', 'kubernetes.wasm.gz']) fs.copyFileSync(path.join(kubernetes, f), path.join(to, f));
fs.copyFileSync(path.join(dreamteamer, 'openview-dreamteamer.mjs'), path.join(vscode, 'openview-dreamteamer.mjs'));
fs.copyFileSync(at('apps/page/src/index.html'), path.join(page, 'index.html'));
for (const f of ['view.html', 'inside.html', 'options.html', 'rules.json']) fs.copyFileSync(at('apps/chrome/src', f), path.join(chrome, f));
const { version } = JSON.parse(fs.readFileSync(at('package.json'), 'utf8'));   // one version for everything here
fs.writeFileSync(path.join(chrome, 'manifest.json'), JSON.stringify({ ...JSON.parse(fs.readFileSync(at('apps/chrome/src/manifest.json'), 'utf8')), version }, null, 2) + '\n');
for (const s of [16, 32, 48, 128]) fs.copyFileSync(at(`logo/icon-${s}.png`), path.join(chrome, `icon-${s}.png`));
fs.copyFileSync(at('logo/icon-256.png'), path.join(vscode, 'icon.png'));
fs.copyFileSync(at('apps/vscode/src/openview.svg'), path.join(vscode, 'openview.svg'));
for (const to of [vscode, chrome]) { fs.copyFileSync(at('LICENSE'), path.join(to, 'LICENSE')); fs.writeFileSync(path.join(to, 'THIRD-PARTY.txt'), notices(inside(frame, ...built), true)); }

// the example keeps the CSS that Tailwind makes, so its views open without a build
execFileSync('npm', ['run', '--silent', 'styles', '-w', 'example-records'], { cwd: at(), stdio: ['ignore', 'ignore', 'pipe'] });

// the example with records is a dreamteamer project: dreamteamer makes its .dreamteamer folder, which git does not keep
execFileSync(process.execPath, [createRequire(import.meta.filename).resolve('dreamteamer/records').replace(/dist[^]*$/, 'bin/dreamteamer.js'), 'compile'], { cwd: at('examples/records'), stdio: ['ignore', 'ignore', 'inherit'] });
