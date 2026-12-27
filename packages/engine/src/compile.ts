// A view and everything it imports, as one script for the closed frame. A view imports files, its framework,
// readers and writers. Nothing else is there, and nothing is fetched.
import { parse } from 'acorn';
import { transform } from 'sucrase';
import { readDeclaration, type Declaration } from './declare.ts';
import { folderOf, resolve } from './paths.ts';
import type { Files, Framework, Reader, Writer } from './types.ts';

export type Compiled = { framework: Framework; script: string; /** each view in it, the opened one first */ views: Map<string, Declaration>; /** every file it is made of */ files: Set<string> };
export const isView = (file: string) => /\.view\.[jt]sx?$/.test(file);
const ENDINGS = ['', '.tsx', '.ts', '.jsx', '.js'];
/** One file as script, and what it imports, in the order written. */
export function translate(file: string, text: string, jsx?: string): { code: string; asked: string[] } {
  try {
    const code = transform(text, { transforms: ['typescript', 'jsx', 'imports'], jsxRuntime: 'automatic', jsxImportSource: jsx, production: true, filePath: file }).code;
    return { code, asked: requires(parse(code, { ecmaVersion: 'latest' })) };
  } catch (e: any) { throw new Error(e.message.includes(file) ? e.message : `${file}: ${e.message}`); }
}
/** The file that an import means, or null. */
export async function findImport(from: string, written: string, read: (file: string) => Promise<string | null>): Promise<{ file: string; text: string } | null> {
  const base = resolve(folderOf(from), written);
  for (const end of ENDINGS) { const text = await read(base + end); if (text != null) return { file: base + end, text }; }
  return null;
}

export async function compile(entry: string, files: Files, readers: Reader[], writers: Writer[], frameworks: Framework[]): Promise<Compiled> {
  if (!isView(entry)) throw new Error(`${entry} is not a view: the name of a view file ends with .view.tsx`);
  const modules: Record<string, { code: string; imports: Record<string, string> }> = {};
  const texts = new Map<string, Promise<string | null>>(), begun = new Set<string>(), views = new Map<string, Declaration>();
  let framework: Framework | undefined;
  // in the frame, a function of a reader or a writer only says what was asked. The reader and the writer stay outside
  const outside = new Map<string, Map<string, string>>();
  const stub = (name: string, kind: 'reader' | 'writer', calls: string[]) => { if (!outside.has(name)) outside.set(name, new Map()); for (const c of calls) outside.get(name)!.set(c, kind); };
  for (const r of readers) stub(r.name, 'reader', Object.keys(r.read));
  for (const w of writers) stub(w.name, 'writer', Object.keys(w.write));

  /** Each file is asked for once, also when many files import it at the same time. */
  const read = (file: string) => { if (!texts.has(file)) texts.set(file, files.read(file)); return texts.get(file)!; };
  const find = async (from: string, written: string): Promise<string> => {
    const got = await findImport(from, written, read);
    if (got) return got.file;
    throw new Error(`${from}: there is no file ${written}`);
  };
  const add = async (file: string): Promise<void> => {
    if (begun.has(file)) return;
    begun.add(file);
    const text = (await read(file))!;
    if (file.endsWith('.css')) { modules[file] = { code: `openview.style(${JSON.stringify(text)});`, imports: {} }; return; }
    if (file.endsWith('.json')) { modules[file] = { code: `module.exports = ${JSON.stringify(JSON.parse(text))};`, imports: {} }; return; }
    const jsx = /from\s+['"]([^'"]+)['"]/g;
    if (!framework) for (const m of text.matchAll(jsx)) framework ??= frameworks.find(f => f.name === m[1]);
    const { code, asked } = translate(file, text, framework?.jsx);
    if (isView(file)) {
      if (!framework) throw new Error(`${file} imports none of: ${frameworks.map(f => f.name).join(', ')}`);
      const view = readDeclaration(file, text, readers, writers, framework);
      views.set(file, view);
      for (const w of Object.values(view.writers)) stub(w.writer, 'writer', [w.call]);
    }
    const made = (modules[file] = { code, imports: {} as Record<string, string> });
    // all at once: over the web, one after the other is slow
    await Promise.all(asked.map(async to => {
      if (/^\.{0,2}\//.test(to)) { const at = await find(file, to); made.imports[to] = at; await add(at); }
      else if (framework?.modules.includes(to) || outside.has(to)) made.imports[to] = to;
      else throw new Error(`${file} imports ${to}, and this software does not have it. It has: ${[...frameworks.flatMap(f => f.modules), ...readers.map(r => r.name), ...writers.map(w => w.name)].join(', ')}`);
    }));
  };

  if (await read(entry) == null) throw new Error(`There is no file ${entry}`);
  await add(entry);
  const stubs = [...outside].map(([name, calls]) => `${JSON.stringify(name)}: { ${[...calls].map(([c, kind]) => `${JSON.stringify(c)}: (...args) => ({ ${kind}: ${JSON.stringify(name)}, call: ${JSON.stringify(c)}, args })`).join(', ')} }`).join(',\n');
  const inside = Object.entries(modules).map(([file, m]) => `${JSON.stringify(file)}: [${JSON.stringify(m.imports)}, function (require, module, exports) {${m.code}\n}]`).join(',\n');
  return { framework: framework!, views, files: new Set(Object.keys(modules)), script: `openview.outside = {${stubs}};\nopenview.files = {${inside}};` };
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
