// What a view needs, read from its text. The view is not run to learn this, so what it says here is all it can reach.
import { parse } from 'acorn';
import { transform } from 'sucrase';
import type { Framework, Reader, Source } from './types.ts';

export type Declaration = { title: string; sources: Record<string, Source>; needs: Record<string, string> };
const KEYS = ['title', 'sources', 'needs'];
const TABLE = /^[a-z_][a-z0-9_]*$/;

export function readDeclaration(file: string, text: string, readers: Reader[], framework: Framework): Declaration {
  const fail = (says: string): never => { throw new Error(`${file}: ${says}`); };
  let tree: any;
  try { tree = parse(transform(text, { transforms: ['typescript', 'jsx'], jsxRuntime: 'classic', production: true, filePath: file }).code, { ecmaVersion: 'latest', sourceType: 'module' }); }
  catch (e: any) { fail(e.message); }

  // the functions it imports from readers, and its name for defineView
  const calls = new Map<string, { reader: string; call: string }>();
  let define = '';
  for (const s of tree.body) if (s.type === 'ImportDeclaration') {
    const from = String(s.source.value), reader = readers.find(r => r.name === from);
    for (const i of s.specifiers) {
      const name = i.type === 'ImportSpecifier' ? i.imported.name : null;
      if (from === framework.name && name === 'defineView') define = i.local.name;
      if (!reader) continue;
      if (!name || !reader.read[name]) fail(`${from} has no ${name ?? 'default export'}. It has: ${Object.keys(reader.read).join(', ')}`);
      calls.set(i.local.name, { reader: from, call: name! });
    }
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

  const out: Declaration = { title: '', sources: {}, needs: {} };
  for (const [key, node] of object(made.arguments[0], 'the first argument of defineView')) {
    if (key === 'title') out.title = String(value(node, 'title'));
    else if (key === 'needs') for (const [name, n] of object(node, 'needs')) out.needs[name] = String(value(n, `needs.${name}`));
    else if (key === 'sources') for (const [name, n] of object(node, 'sources')) {
      if (!TABLE.test(name)) fail(`the source ${name} must be named with small letters, digits and _`);
      const call = n.type === 'CallExpression' && n.callee.type === 'Identifier' ? calls.get(n.callee.name) : undefined;
      if (!call) fail(`the source ${name} is a call of a function imported from a reader. This software has: ${readers.map(r => r.name).join(', ') || 'no readers'}`);
      out.sources[name] = { ...call!, args: n.arguments.map((a: any) => value(a, `the source ${name}`)) };
    } else fail(`defineView has no ${key}. It has: ${KEYS.join(', ')}`);
  }
  if (!out.title) fail('the view has no title');
  return out;
}
