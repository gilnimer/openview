// The reader itself, for the software that runs the engine.
import { parse, type ParserPlugin } from '@babel/parser';
import type { Column, Files, Gap, Reader, Row, Rows } from '@openview/engine';
import { TABLES, type CodeTable } from './tables.ts';

const CODE = /\.([cm]?ts|tsx|[cm]?js|jsx)$/, MADE = new Set(['dist', 'build', 'out', 'coverage']);
const METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'all']);
const KEY = /^(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)\s+(\/\S*)$/, URL = /^([a-z][a-z0-9+.-]*:\/\/)(?:[^@/\s]*@)?([^/:?#\s]+)([^?#\s]*)/i;

/** The routes and the addresses of one file, from its syntax tree. */
function readFile(file: string, text: string, routes: Row[], urls: Row[]) {
  const ts = /ts$|tsx$/.test(file), plugins: ParserPlugin[] = [...(ts ? ['typescript' as const, 'decorators-legacy' as const] : ['decorators' as const]), ...(/(\.tsx|\.[cm]?jsx?)$/.test(file) ? ['jsx' as const] : [])];
  const written = (n: any): string | null => (n?.type === 'StringLiteral' ? n.value : n?.type === 'TemplateLiteral' && !n.expressions.length ? n.quasis[0].value.cooked : null);
  const visit = (n: any) => {
    if (Array.isArray(n)) { n.forEach(visit); return; }
    if (!n || typeof n.type !== 'string') return;
    const line = n.loc.start.line;
    if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && !n.callee.computed) {
      const at = written(n.arguments[0]);
      if (METHODS.has(n.callee.property.name) && at?.startsWith('/') && n.arguments.length > 1) routes.push({ file, line, method: n.callee.property.name.toUpperCase(), path: at });
    } else if (n.type === 'ObjectProperty') {
      const m = KEY.exec(written(n.key) ?? '');
      if (m) routes.push({ file, line, method: m[1], path: m[2] });
    }
    const m = URL.exec(written(n) ?? '');
    if (m) urls.push({ file, line, url: m[1] + m[2] + m[3], host: m[2].toLowerCase() });
    for (const [k, v] of Object.entries(n)) if (v && typeof v === 'object' && k !== 'loc' && k !== 'extra') visit(v);
  };
  visit(parse(text, { sourceType: 'unambiguous', plugins, allowReturnOutsideFunction: true }).program);
}

async function readCode(files: Files, at: string): Promise<{ tables: Record<CodeTable, Row[]>; gaps: Gap[] }> {
  const all = await files.list(at);
  if (!all) throw new Error(`There is no folder ${at}`);
  const tables: Record<CodeTable, Row[]> = { files: [], routes: [], urls: [] }, gaps: Gap[] = [];
  const names = all.filter(f => CODE.test(f) && !f.slice(at.length).split('/').some(s => MADE.has(s))).sort(), texts = await Promise.all(names.map(f => files.read(f)));
  names.forEach((file, i) => {
    const text = texts[i];
    if (text == null) return;   // it is gone since the list was made
    tables.files.push({ file, lines: text.split('\n').length, test: /\.(test|spec)\.[^.]+$|\/(tests?|__tests__|e2e)\//.test(file.slice(at.length)) });
    try { readFile(file, text, tables.routes, tables.urls); } catch (e: any) { gaps.push({ file, says: `it could not be read as code: ${e.message}` }); }
  });
  return { tables, gaps };
}

export const code: Reader = {
  name: '@openview/code',
  read: {
    async code({ files, path, once }, folder: string | string[], table: CodeTable): Promise<Rows> {
      if (!Object.hasOwn(TABLES, table ?? '')) throw new Error(`code() has no table ${table}. It has: ${Object.keys(TABLES).join(', ')}`);
      const read = await Promise.all([folder].flat().map(path).map(at => once(at, () => readCode(files, at))));
      const columns = TABLES[table].split(' — ')[0].split(', ').map((name): Column => ({ name, type: name === 'line' || name === 'lines' ? 'integer' : name === 'test' ? 'yes-no' : 'text' }));
      return { columns, rows: read.flatMap(r => r.tables[table]), gaps: read.flatMap(r => r.gaps) };
    },
  },
};
