// A view and everything it imports, as one script for the closed frame. A view imports files, its framework and
// readers. Nothing else is there, and nothing is fetched.
import { parse } from 'acorn';
import { transform } from 'sucrase';
import { readDeclaration, type Declaration } from './declare.ts';
import { folderOf, resolve } from './paths.ts';
import type { Files, Framework, Reader } from './types.ts';

export type Compiled = { framework: Framework; script: string; /** each view in it, the opened one first */ views: Map<string, Declaration>; /** every file it is made of */ files: Set<string> };
export const isView = (file: string) => /\.view\.[jt]sx?$/.test(file);
const ENDINGS = ['', '.tsx', '.ts', '.jsx', '.js'];

export async function compile(entry: string, files: Files, readers: Reader[], frameworks: Framework[]): Promise<Compiled> {
  if (!isView(entry)) throw new Error(`${entry} is not a view: the name of a view file ends with .view.tsx`);
  const modules: Record<string, { code: string; imports: Record<string, string> }> = {};
  const texts = new Map<string, string>(), views = new Map<string, Declaration>();
  let framework: Framework | undefined;

  const find = async (from: string, written: string): Promise<string> => {
    const base = resolve(folderOf(from), written);
    for (const end of ENDINGS) {
      if (texts.has(base + end)) return base + end;
      const text = await files.read(base + end);
      if (text != null) { texts.set(base + end, text); return base + end; }
    }
    throw new Error(`${from}: there is no file ${written}`);
  };
  const add = async (file: string): Promise<void> => {
    if (modules[file]) return;
    const text = texts.get(file)!;
    if (file.endsWith('.css')) { modules[file] = { code: `openview.style(${JSON.stringify(text)});`, imports: {} }; return; }
    if (file.endsWith('.json')) { modules[file] = { code: `module.exports = ${JSON.stringify(JSON.parse(text))};`, imports: {} }; return; }
    const jsx = /from\s+['"]([^'"]+)['"]/g;
    if (!framework) for (const m of text.matchAll(jsx)) framework ??= frameworks.find(f => f.name === m[1]);
    let code: string, asked: string[];
    try {
      code = transform(text, { transforms: ['typescript', 'jsx', 'imports'], jsxRuntime: 'automatic', jsxImportSource: framework?.jsx, production: true, filePath: file }).code;
      asked = requires(parse(code, { ecmaVersion: 'latest' }));
    } catch (e: any) { throw new Error(e.message.includes(file) ? e.message : `${file}: ${e.message}`); }
    const made = (modules[file] = { code, imports: {} as Record<string, string> });
    for (const to of asked) {
      if (/^\.{0,2}\//.test(to)) { const at = await find(file, to); made.imports[to] = at; await add(at); }
      else if (framework?.modules.includes(to) || readers.some(r => r.name === to)) made.imports[to] = to;
      else throw new Error(`${file} imports ${to}, and this software does not have it. It has: ${[...frameworks.flatMap(f => f.modules), ...readers.map(r => r.name)].join(', ')}`);
    }
  };

  const text = await files.read(entry);
  if (text == null) throw new Error(`There is no file ${entry}`);
  texts.set(entry, text);
  await add(entry);
  if (!framework) throw new Error(`${entry} imports none of: ${frameworks.map(f => f.name).join(', ')}`);
  for (const file of [entry, ...Object.keys(modules).filter(f => f !== entry && isView(f))]) views.set(file, readDeclaration(file, texts.get(file)!, readers, framework));

  // in the frame, a reader's function only says what was asked. The reader itself stays outside
  const outside = readers.map(r => `${JSON.stringify(r.name)}: { ${Object.keys(r.read).map(c => `${c}: (...args) => ({ reader: ${JSON.stringify(r.name)}, call: ${JSON.stringify(c)}, args })`).join(', ')} }`).join(',\n');
  const inside = Object.entries(modules).map(([file, m]) => `${JSON.stringify(file)}: [${JSON.stringify(m.imports)}, function (require, module, exports) {${m.code}\n}]`).join(',\n');
  return { framework, views, files: new Set(Object.keys(modules)), script: `openview.readers = {${outside}};\nopenview.files = {${inside}};` };
}

/** The names a compiled file asks for, from its tree. */
function requires(tree: any): string[] {
  const out = new Set<string>();
  const walk = (n: any) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.type === 'CallExpression' && n.callee.name === 'require' && typeof n.arguments[0]?.value === 'string') out.add(n.arguments[0].value);
    for (const k in n) if (k !== 'type' && k !== 'start' && k !== 'end') walk(n[k]);
  };
  walk(tree);
  return [...out];
}
