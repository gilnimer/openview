// What a view needs, read from its text. The view is not run to learn this, so what it says here is all it can reach.
import { parse } from 'acorn';
import { transform } from 'sucrase';
import type { Framework, Reader, ReaderCall, Writer, WriterCall } from './types.ts';

export type Declaration = { title: string; readers: Record<string, ReaderCall>; writers: Record<string, WriterCall>; needs: Record<string, string> };
const KEYS = ['title', 'readers', 'writers', 'needs'];
const NAME = /^[a-z_][a-z0-9_]*$/;

export function readDeclaration(file: string, text: string, readers: Reader[], writers: Writer[], framework: Framework): Declaration {
  const fail = (says: string): never => { throw new Error(`${file}: ${says}`); };
  let tree: any;
  try { tree = parse(transform(text, { transforms: ['typescript', 'jsx'], jsxRuntime: 'classic', production: true, filePath: file }).code, { ecmaVersion: 'latest', sourceType: 'module' }); }
  catch (e: any) { fail(e.message); }

  // the functions it imports from packages, and its name for defineView
  const imported = new Map<string, { from: string; name: string }>();
  let define = '';
  for (const s of tree.body) if (s.type === 'ImportDeclaration') for (const i of s.specifiers) {
    const from = String(s.source.value), name = i.type === 'ImportSpecifier' ? i.imported.name : 'default';
    if (from === framework.name && name === 'defineView') define = i.local.name;
    else if (!/^[./]/.test(from) && !framework.modules.includes(from)) imported.set(i.local.name, { from, name });
  }
  const made = tree.body.find((s: any) => s.type === 'ExportDefaultDeclaration')?.declaration;
  if (!define || made?.type !== 'CallExpression' || made.callee.name !== define) fail(`a view file ends with: export default defineView({ title: '…' }, function Name() { … }), with defineView from ${framework.name}`);

  const value = (n: any, where: string): unknown => {
    if (n.type === 'Literal' && !n.regex) return n.value;
    if (n.type === 'TemplateLiteral' && !n.expressions.length) return n.quasis[0].value.cooked;
    if (n.type === 'UnaryExpression' && n.operator === '-' && n.argument.type === 'Literal') return -n.argument.value;
    if (n.type === 'ArrayExpression') return n.elements.map((e: any) => value(e, where));
    if (n.type === 'ObjectExpression') return Object.fromEntries(n.properties.map((p: any) => {
      if (p.type !== 'Property' || p.computed || p.method || p.shorthand) fail(`${where} is written out in full: no spread, shorthand or method`);
      return [p.key.name ?? String(p.key.value), value(p.value, where)];
    }));
    return fail(`${where} is written out in full: text, numbers, yes or no, lists and objects. The engine reads it without running the view`);
  };
  const object = (n: any, where: string): [string, any][] => {
    if (n?.type !== 'ObjectExpression') fail(`${where} is an object: { … }`);
    return n.properties.map((p: any) => (p.type === 'Property' && !p.computed && !p.method && !p.shorthand ? [p.key.name ?? String(p.key.value), p.value] : fail(`${where} is written out in full: no spread, shorthand or method`)));
  };

  /** One line of `readers` or `writers`: a call of an imported function, with its arguments. */
  const call = (kind: 'reader' | 'writer', name: string, n: any, has: string[]) => {
    if (!NAME.test(name)) fail(`the ${kind} ${name} must be named with small letters, digits and _`);
    const f = n.type === 'CallExpression' && n.callee.type === 'Identifier' ? imported.get(n.callee.name) : undefined;
    if (!f) return fail(`the ${kind} ${name} is a call of a function imported from a ${kind}. This software has: ${has.join(', ') || `no ${kind}s`}`);
    return { from: f.from, call: f.name, args: n.arguments.map((a: any) => value(a, `the ${kind} ${name}`)) as unknown[] };
  };
  const known = (from: string, call: string, calls: object) => { if (!Object.hasOwn(calls, call)) fail(`${from} has no ${call}. It has: ${Object.keys(calls).join(', ')}`); };

  const out: Declaration = { title: '', readers: {}, writers: {}, needs: {} };
  for (const [key, node] of object(made.arguments[0], 'the first argument of defineView')) {
    if (key === 'title') out.title = String(value(node, 'title'));
    else if (key === 'needs') for (const [name, n] of object(node, 'needs')) out.needs[name] = String(value(n, `needs.${name}`));
    else if (key === 'readers') for (const [name, n] of object(node, 'readers')) {
      const has = readers.map(r => r.name), c = call('reader', name, n, has), reader = readers.find(r => r.name === c.from);
      if (!reader) return fail(`the reader ${name} comes from ${c.from}, and this software does not have it. It has: ${has.join(', ') || 'no readers'}`);
      known(c.from, c.call, reader.read);
      out.readers[name] = { reader: c.from, call: c.call, args: c.args };
    } else if (key === 'writers') for (const [name, n] of object(node, 'writers')) {
      // a view opens also where its writer is not there: it can then change nothing, and useWriter says why
      const c = call('writer', name, n, writers.map(w => w.name)), writer = writers.find(w => w.name === c.from);
      if (readers.some(r => r.name === c.from)) fail(`the writer ${name} comes from ${c.from}, which only reads`);
      if (writer) known(c.from, c.call, writer.write);
      out.writers[name] = { writer: c.from, call: c.call, args: c.args };
    } else fail(`defineView has no ${key}. It has: ${KEYS.join(', ')}`);
  }
  if (!out.title) fail('the view has no title');
  return out;
}
