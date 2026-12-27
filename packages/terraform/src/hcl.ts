// HCL, read statically: a file as blocks and attributes with their lines, each attribute's expression as
// text and as a tree, the references the tree names, and a small evaluator for what literals and declared
// values decide (strings, numbers, lists, objects, variables, locals, conditions and common functions).
// What depends on the cloud — an id, a computed attribute, a file read at plan time — stays UNKNOWN.

export type Attr = { name: string; expr: string; line: number; ast: Node };
export type Block = { type: string; labels: string[]; line: number; attrs: Attr[]; blocks: Block[] };
export type Node =
  | { t: 'lit'; v: unknown } | { t: 'tmpl'; parts: (string | Node)[] } | { t: 'ref'; root: string; path: (string | number | Node)[] }
  | { t: 'call'; fn: string; args: Node[]; expand?: boolean } | { t: 'list'; items: Node[] } | { t: 'obj'; entries: [Node, Node][] }
  | { t: 'cond'; c: Node; a: Node; b: Node } | { t: 'bin'; op: string; a: Node; b: Node } | { t: 'un'; op: string; a: Node }
  | { t: 'unknown'; why: string; refs: Node[] } | { t: 'index'; of: Node; path: (string | number | Node)[] }
  | { t: 'for'; obj: boolean; k: string | null; v: string; coll: Node; key: Node | null; val: Node; cond: Node | null; group: boolean };

export const UNKNOWN: unique symbol = Symbol('unknown');
export type Value = unknown;

// ---- the file: blocks and attributes ------------------------------------------------------------------------
/** A file as blocks and attributes. What it cannot read — a line that is neither an attribute nor a block, a
 *  block never closed, an expression it cannot parse — goes to `problems`, with its line: the file is still read. */
export function parseHcl(text: string, problems: { line: number; message: string }[] = []): Block {
  let i = 0;
  const n = text.length;
  const lineStarts: number[] = [0];
  for (let k = 0; k < n; k++) if (text[k] === '\n') lineStarts.push(k + 1);
  const lineOf = (p: number) => { let lo = 0, hi = lineStarts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (lineStarts[m] <= p) lo = m; else hi = m - 1; } return lo + 1; };
  const skip = (newlines: boolean) => {
    for (;;) {
      const c = text[i];
      if (c === ' ' || c === '\t' || c === '\r' || (newlines && c === '\n')) i++;
      else if (c === '#' || (c === '/' && text[i + 1] === '/')) { while (i < n && text[i] !== '\n') i++; }
      else if (c === '/' && text[i + 1] === '*') { const e = text.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; }
      else return;
    }
  };
  const ident = () => { const m = /^[A-Za-z_][\w-]*/.exec(text.slice(i, i + 200)); if (!m) return null; i += m[0].length; return m[0]; };
  // skip a quoted string from i (at the quote), with its ${ } and %{ } parts
  const skipString = () => {
    i++;
    while (i < n && text[i] !== '"') {
      if (text[i] === '\\') i += 2;
      else if ((text[i] === '$' || text[i] === '%') && text[i + 1] === '{') { i += 2; skipExpr('}'); i++; }
      else if (text[i] === '\n') return;   // an unclosed string ends at the line
      else i++;
    }
    i++;
  };
  const skipHeredoc = () => {
    const m = /^<<(-?)([A-Za-z_]\w*)[^\n]*\n/.exec(text.slice(i, i + 200))!;
    i += m[0].length;
    for (;;) {
      const e = text.indexOf('\n', i);
      const ln = text.slice(i, e < 0 ? n : e);
      i = e < 0 ? n : e + 1;
      if (ln.trim() === m[2] || i >= n) return;
    }
  };
  // skip an expression until a newline (or `stop`) at depth 0
  const skipExpr = (stop?: string) => {
    let depth = 0;
    while (i < n) {
      const c = text[i];
      if (c === '"') { skipString(); continue; }
      if (c === '<' && text[i + 1] === '<' && /^<<-?[A-Za-z_]/.test(text.slice(i, i + 4))) { skipHeredoc(); if (depth === 0 && !stop) return; continue; }
      if (c === '#' || (c === '/' && text[i + 1] === '/')) { if (depth === 0 && !stop) return; while (i < n && text[i] !== '\n') i++; continue; }
      if (c === '/' && text[i + 1] === '*') { const e = text.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
      if (c === '(' || c === '[' || c === '{') depth++;
      else if (c === ')' || c === ']' || c === '}') { if (depth === 0) return; depth--; }
      else if (c === '\n' && depth === 0 && !stop) return;
      i++;
    }
  };
  const body = (b: Block, closing: boolean) => {
    for (;;) {
      skip(true);
      if (i >= n) { if (closing) problems.push({ line: b.line, message: `the ${[b.type, ...b.labels.map(l => `"${l}"`)].join(' ')} block opened here is never closed` }); return; }
      if (text[i] === '}') { if (closing) { i++; return; } problems.push({ line: lineOf(i), message: 'a } closes no block' }); i++; continue; }
      const at = i;
      const name = ident();
      if (!name) { const s = i; while (i < n && text[i] !== '\n') i++; problems.push({ line: lineOf(at), message: `not read: ${JSON.stringify(text.slice(s, i).trim().slice(0, 60))}` }); continue; }   // not HCL here: skip the line
      skip(false);
      if (text[i] === '=' && text[i + 1] !== '=') {
        i++; skip(false);
        const s = i; skipExpr();
        const expr = text.slice(s, i).trim();
        const ast = parseExpr(expr);
        if (ast.t === 'unknown' && ast.why.startsWith('not read')) problems.push({ line: lineOf(at), message: `${name}: the expression is ${ast.why}` });
        b.attrs.push({ name, expr, line: lineOf(at), ast });
        continue;
      }
      const labels: string[] = [];
      while (i < n && text[i] !== '{' && text[i] !== '\n') {
        if (text[i] === '"') { const s = i; skipString(); labels.push(JSON.parse(text.slice(s, i).replace(/\\\$/g, '$'))); }
        else { const l = ident(); if (l) labels.push(l); else i++; }
        skip(false);
      }
      if (text[i] !== '{') { problems.push({ line: lineOf(at), message: `${name} is neither an attribute (name = value) nor a block (name { … })` }); continue; }
      i++;
      const child: Block = { type: name, labels, line: lineOf(at), attrs: [], blocks: [] };
      body(child, true);
      b.blocks.push(child);
    }
  };
  const root: Block = { type: '', labels: [], line: 1, attrs: [], blocks: [] };
  body(root, false);
  return root;
}

// ---- an expression as a tree ----------------------------------------------------------------------------------
type Tok = { k: 'num' | 'str' | 'id' | 'op' | 'heredoc' | 'end'; v: string };

function tokens(s: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '#' || (c === '/' && s[i + 1] === '/')) { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === '/' && s[i + 1] === '*') { const e = s.indexOf('*/', i + 2); i = e < 0 ? s.length : e + 2; continue; }
    if (c === '"') {
      let j = i + 1, depth = 0;
      while (j < s.length) {
        if (s[j] === '\\') { j += 2; continue; }
        if ((s[j] === '$' || s[j] === '%') && s[j + 1] === '{') { depth++; j += 2; continue; }
        if (depth > 0 && s[j] === '"') { j++; while (j < s.length && s[j] !== '"') { if (s[j] === '\\') j++; j++; } j++; continue; }
        if (depth > 0 && s[j] === '{') { depth++; j++; continue; }
        if (depth > 0 && s[j] === '}') { depth--; j++; continue; }
        if (depth === 0 && s[j] === '"') break;
        j++;
      }
      out.push({ k: 'str', v: s.slice(i + 1, j) }); i = j + 1; continue;
    }
    const h = /^<<(-?)([A-Za-z_]\w*)[^\n]*\n/.exec(s.slice(i));
    if (h) {
      const rest = s.slice(i + h[0].length).split('\n');
      const end = rest.findIndex(l => l.trim() === h[2]);
      let lines = rest.slice(0, end < 0 ? rest.length : end);
      if (h[1]) { const pad = Math.min(...lines.filter(l => l.trim()).map(l => /^\s*/.exec(l)![0].length)); lines = lines.map(l => l.slice(pad)); }
      out.push({ k: 'heredoc', v: lines.join('\n') + '\n' });
      i += h[0].length + rest.slice(0, (end < 0 ? rest.length : end) + 1).join('\n').length + 1; continue;
    }
    const num = /^\d+(\.\d+)?([eE][+-]?\d+)?/.exec(s.slice(i));
    if (num) { out.push({ k: 'num', v: num[0] }); i += num[0].length; continue; }
    const id = /^[A-Za-z_][\w-]*/.exec(s.slice(i));
    if (id) { out.push({ k: 'id', v: id[0] }); i += id[0].length; continue; }
    const op = /^(\.\.\.|==|!=|<=|>=|&&|\|\||=>|\[\*\]|\.\*|[-+*/%<>!?:.,()[\]{}=])/.exec(s.slice(i));
    if (op) { out.push({ k: 'op', v: op[0] }); i += op[0].length; continue; }
    i++;
  }
  out.push({ k: 'end', v: '' });
  return out;
}

/** The parts of a template string: text, and the trees of its ${ } parts. A %{ } directive makes it unknown. */
function template(raw: string, heredoc = false): Node {
  const parts: (string | Node)[] = [];
  let i = 0, buf = '';
  while (i < raw.length) {
    if (!heredoc && raw[i] === '\\') {
      const e = raw[i + 1];
      buf += e === 'n' ? '\n' : e === 't' ? '\t' : e === 'r' ? '\r' : e === 'u' ? String.fromCharCode(parseInt(raw.slice(i + 2, i + 6), 16)) : e;
      i += e === 'u' ? 6 : 2; continue;
    }
    if ((raw[i] === '$' || raw[i] === '%') && raw[i + 1] === raw[i] && raw[i + 2] === '{') { buf += raw[i] + '{'; i += 3; continue; }
    if ((raw[i] === '$' || raw[i] === '%') && raw[i + 1] === '{') {
      let j = i + 2, depth = 1;
      while (j < raw.length && depth) { if (raw[j] === '"') { j++; while (j < raw.length && raw[j] !== '"') { if (raw[j] === '\\') j++; j++; } } else if (raw[j] === '{') depth++; else if (raw[j] === '}') depth--; j++; }
      const inner = raw.slice(i + 2, j - 1).replace(/^~|~$/g, '');
      if (buf) parts.push(buf); buf = '';
      const node = parseExpr(inner);
      parts.push(raw[i] === '%' ? { t: 'unknown', why: 'a template directive', refs: [node] } : node);
      i = j; continue;
    }
    buf += raw[i++];
  }
  if (buf || !parts.length) parts.push(buf);
  return parts.length === 1 && typeof parts[0] === 'string' ? { t: 'lit', v: parts[0] } : { t: 'tmpl', parts };
}

export function parseExpr(src: string): Node {
  const ts = tokens(src);
  let p = 0;
  const peek = (v?: string) => (v == null ? ts[p] : ts[p].k === 'op' && ts[p].v === v);
  const eat = (v: string) => { if (peek(v)) { p++; return true; } return false; };
  const expect = (v: string) => { if (!eat(v)) throw new Error(`expected ${v}`); };
  const PREC: Record<string, number> = { '||': 1, '&&': 2, '==': 3, '!=': 3, '<': 4, '>': 4, '<=': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6 };

  const expr = (): Node => {
    const c = binary(0);
    if (eat('?')) { const a = expr(); expect(':'); const b = expr(); return { t: 'cond', c, a, b }; }
    return c;
  };
  const binary = (min: number): Node => {
    let a = unary();
    for (;;) {
      const t = ts[p];
      const pr = t.k === 'op' ? PREC[t.v] : undefined;
      if (pr == null || pr < min) break;
      p++;
      const b = binary(pr + 1);
      a = { t: 'bin', op: t.v, a, b };
    }
    return a;
  };
  const unary = (): Node => {
    if (eat('!')) return { t: 'un', op: '!', a: unary() };
    if (eat('-')) return { t: 'un', op: '-', a: unary() };
    return postfix(primary());
  };
  const postfix = (n: Node): Node => {
    for (;;) {
      if (peek('.') && ts[p + 1].k !== 'end') {
        p++;
        const t = ts[p++];
        const step = t.k === 'num' ? Number(t.v) : t.v;
        n = n.t === 'ref' ? { ...n, path: [...n.path, step] } : { t: 'index', of: n, path: [step] };
      } else if (peek('[*]') || peek('.*')) {
        p++;
        while (peek('.')) { p++; p++; }
        n = { t: 'unknown', why: 'a splat', refs: [n] };
      } else if (peek('[')) {
        p++;
        const k = expr();
        expect(']');
        const step = k.t === 'lit' && (typeof k.v === 'number' || typeof k.v === 'string') ? k.v as string | number : k;
        n = n.t === 'ref' ? { ...n, path: [...n.path, step] } : { t: 'index', of: n, path: [step] };
      } else return n;
    }
  };
  const primary = (): Node => {
    const t = ts[p];
    if (t.k === 'num') { p++; return { t: 'lit', v: Number(t.v) }; }
    if (t.k === 'str') { p++; return template(t.v); }
    if (t.k === 'heredoc') { p++; return template(t.v, true); }
    if (t.k === 'id') {
      p++;
      if (t.v === 'true' || t.v === 'false') return { t: 'lit', v: t.v === 'true' };
      if (t.v === 'null') return { t: 'lit', v: null };
      if (peek('(')) {
        p++;
        const args: Node[] = [];
        let expand = false;
        while (!peek(')') && ts[p].k !== 'end') { args.push(expr()); if (eat('...')) expand = true; if (!eat(',')) break; }
        expect(')');
        return { t: 'call', fn: t.v, args, expand };
      }
      return { t: 'ref', root: t.v, path: [] };
    }
    if (eat('(')) { const e = expr(); expect(')'); return e; }
    if (eat('[')) {
      if (ts[p].k === 'id' && ts[p].v === 'for') return forExpr(']');
      const items: Node[] = [];
      while (!peek(']') && ts[p].k !== 'end') { items.push(expr()); if (!eat(',')) break; }
      expect(']');
      return { t: 'list', items };
    }
    if (eat('{')) {
      if (ts[p].k === 'id' && ts[p].v === 'for') return forExpr('}');
      const entries: [Node, Node][] = [];
      while (!peek('}') && ts[p].k !== 'end') {
        const kt = ts[p];
        let k: Node;
        if (kt.k === 'id' && ts[p + 1].k === 'op' && (ts[p + 1].v === '=' || ts[p + 1].v === ':')) { p++; k = { t: 'lit', v: kt.v }; }
        else k = expr();
        if (!eat('=')) expect(':');
        entries.push([k, expr()]);
        eat(',');
      }
      expect('}');
      return { t: 'obj', entries };
    }
    throw new Error(`unexpected ${t.v || 'end'}`);
  };
  // [for v in coll : val if cond], [for k, v in coll : …], {for k, v in coll : key => val…}
  const forExpr = (close: string): Node => {
    p++;   // for
    const a = ts[p++].v;
    let k: string | null = null, v = a;
    if (eat(',')) { k = a; v = ts[p++].v; }
    if (ts[p].k === 'id' && ts[p].v === 'in') p++; else throw new Error('expected in');
    const coll = expr();
    expect(':');
    let key: Node | null = null, val = expr(), group = false;
    if (close === '}') { expect('=>'); key = val; val = expr(); group = eat('...'); }
    let cond: Node | null = null;
    if (ts[p].k === 'id' && ts[p].v === 'if') { p++; cond = expr(); }
    expect(close);
    return { t: 'for', obj: close === '}', k, v, coll, key, val, cond, group };
  };
  try {
    if (!src.trim()) return { t: 'lit', v: null };
    const e = expr();
    return e;
  } catch (err: any) {
    return { t: 'unknown', why: `not read: ${err.message}`, refs: [] };
  }
}

/** Every reference the tree names: var.x, local.x, module.m.out, data.t.n, t.n (with the rest of its path). */
export function refsOf(n: Node, out: { root: string; path: (string | number)[] }[] = []): { root: string; path: (string | number)[] }[] {
  const steps = (ps: (string | number | Node)[]) => ps.filter((s): s is string | number => typeof s !== 'object');
  switch (n.t) {
    case 'ref': out.push({ root: n.root, path: steps(n.path) }); n.path.forEach(s => typeof s === 'object' && refsOf(s, out)); break;
    case 'tmpl': n.parts.forEach(x => typeof x !== 'string' && refsOf(x, out)); break;
    case 'call': n.args.forEach(a => refsOf(a, out)); break;
    case 'list': n.items.forEach(a => refsOf(a, out)); break;
    case 'obj': n.entries.forEach(([k, v]) => { refsOf(k, out); refsOf(v, out); }); break;
    case 'cond': refsOf(n.c, out); refsOf(n.a, out); refsOf(n.b, out); break;
    case 'bin': refsOf(n.a, out); refsOf(n.b, out); break;
    case 'un': refsOf(n.a, out); break;
    case 'unknown': n.refs.forEach(r => refsOf(r, out)); break;
    case 'index': refsOf(n.of, out); n.path.forEach(s => typeof s === 'object' && refsOf(s, out)); break;
    case 'for': {
      refsOf(n.coll, out);
      const inner = [n.key, n.val, n.cond].filter((x): x is Node => !!x).flatMap(x => refsOf(x));
      out.push(...inner.filter(r => r.root !== n.v && r.root !== n.k));
      break;
    }
  }
  return out;
}

/** Whether a tree is a literal: no reference, no call that reads anything. */
export const isLiteral = (n: Node) => refsOf(n).length === 0 && !JSON.stringify(n).includes('"t":"unknown"');

// ---- evaluation -----------------------------------------------------------------------------------------------
export type Scope = { ref: (root: string, path: (string | number)[]) => Value };

const known = (...vs: Value[]) => vs.every(v => v !== UNKNOWN);
/** A value's part along a path: an index into a list, a key into an object; anything else is unknown. */
export function walk(v: Value, p: (string | number)[]): Value {
  for (const s of p) {
    if (v === UNKNOWN || v == null || typeof v !== 'object') return UNKNOWN;
    const o = v as any;
    v = Array.isArray(o) ? (typeof s === 'number' && s < o.length ? o[s] : UNKNOWN) : String(s) in o ? o[String(s)] : UNKNOWN;
  }
  return v === undefined ? UNKNOWN : v;
}
const isObj = (v: Value): v is Record<string, Value> => v != null && typeof v === 'object' && !Array.isArray(v);

export function evaluate(n: Node, scope: Scope): Value {
  const ev = (x: Node) => evaluate(x, scope);
  const step = (v: Value, s: string | number | Node): Value => {
    if (v === UNKNOWN) return UNKNOWN;
    const k = typeof s === 'object' ? ev(s) : s;
    if (k === UNKNOWN) return UNKNOWN;
    if (Array.isArray(v)) return typeof k === 'number' && k < v.length ? v[k] : UNKNOWN;
    if (isObj(v)) return String(k) in v ? v[String(k)] : UNKNOWN;
    return UNKNOWN;
  };
  switch (n.t) {
    case 'lit': return n.v;
    case 'tmpl': { const vs = n.parts.map(x => (typeof x === 'string' ? x : ev(x))); return known(...vs) && vs.every(v => v == null || typeof v !== 'object') ? vs.map(v => (v == null ? '' : String(v))).join('') : UNKNOWN; }
    case 'ref': {
      const dyn = n.path.findIndex(s => typeof s === 'object');
      const fixed = (dyn < 0 ? n.path : n.path.slice(0, dyn)) as (string | number)[];
      let v = scope.ref(n.root, fixed);
      if (dyn >= 0) for (const s of n.path.slice(dyn)) v = step(v, s);
      return v;
    }
    case 'index': { let v = ev(n.of); for (const s of n.path) v = step(v, s); return v; }
    case 'list': { const vs = n.items.map(ev); return known(...vs) ? vs : UNKNOWN; }
    case 'obj': { const o: Record<string, Value> = {}; for (const [k, v] of n.entries) { const kk = ev(k), vv = ev(v); if (!known(kk, vv)) return UNKNOWN; o[String(kk)] = vv; } return o; }
    case 'cond': { const c = ev(n.c); return c === UNKNOWN ? UNKNOWN : c ? ev(n.a) : ev(n.b); }
    case 'un': { const a = ev(n.a); return a === UNKNOWN ? UNKNOWN : n.op === '!' ? !a : -(a as number); }
    case 'bin': {
      if (n.op === '&&') { const a = ev(n.a); if (a === false) return false; const b = ev(n.b); if (b === false) return false; return known(a, b) ? !!(a && b) : UNKNOWN; }
      if (n.op === '||') { const a = ev(n.a); if (a === true) return true; const b = ev(n.b); if (b === true) return true; return known(a, b) ? !!(a || b) : UNKNOWN; }
      const a = ev(n.a), b = ev(n.b);
      if (!known(a, b)) return UNKNOWN;
      switch (n.op) {
        case '==': return JSON.stringify(a) === JSON.stringify(b);
        case '!=': return JSON.stringify(a) !== JSON.stringify(b);
        case '<': return (a as number) < (b as number); case '>': return (a as number) > (b as number);
        case '<=': return (a as number) <= (b as number); case '>=': return (a as number) >= (b as number);
        case '+': return Number(a) + Number(b); case '-': return Number(a) - Number(b);
        case '*': return Number(a) * Number(b); case '/': return Number(a) / Number(b); case '%': return Number(a) % Number(b);
      }
      return UNKNOWN;
    }
    case 'call': return call(n, scope);
    case 'unknown': return UNKNOWN;
    case 'for': {
      const c = ev(n.coll);
      if (c === UNKNOWN || c == null || typeof c !== 'object') return UNKNOWN;
      const pairs: [Value, Value][] = Array.isArray(c) ? c.map((x, i) => [i, x]) : Object.entries(c);
      const list: Value[] = [];
      const obj: Record<string, Value> = {};
      for (const [kk, vv] of pairs) {
        const inner: Scope = { ref: (r, p) => (r === n.v ? walk(vv, p) : r === n.k ? walk(kk, p) : scope.ref(r, p)) };
        if (n.cond) { const ok = evaluate(n.cond, inner); if (ok === UNKNOWN) return UNKNOWN; if (!ok) continue; }
        const val = evaluate(n.val, inner);
        if (val === UNKNOWN) return UNKNOWN;
        if (!n.obj) { list.push(val); continue; }
        const key = evaluate(n.key!, inner);
        if (key === UNKNOWN) return UNKNOWN;
        if (n.group) ((obj[String(key)] ??= []) as Value[]).push(val); else obj[String(key)] = val;
      }
      return n.obj ? obj : list;
    }
  }
}

function call(n: Extract<Node, { t: 'call' }>, scope: Scope): Value {
  if (n.fn === 'try') { for (const a of n.args) { const v = evaluate(a, scope); if (v !== UNKNOWN) return v; } return UNKNOWN; }
  if (n.fn === 'can') return UNKNOWN;
  let args = n.args.map(a => evaluate(a, scope));
  if (!known(...args)) {
    if (n.fn === 'coalesce') { for (const a of args) { if (a === UNKNOWN) return UNKNOWN; if (a != null && a !== '') return a; } }
    return UNKNOWN;
  }
  if (n.expand && Array.isArray(args[args.length - 1])) args = [...args.slice(0, -1), ...(args[args.length - 1] as Value[])];
  const s = (v: Value) => String(v ?? '');
  const list = (v: Value): Value[] => (Array.isArray(v) ? v : isObj(v) ? Object.values(v) : []);
  const F: Record<string, (...a: any[]) => Value> = {
    upper: v => s(v).toUpperCase(), lower: v => s(v).toLowerCase(), title: v => s(v).replace(/\b\w/g, c => c.toUpperCase()),
    trimspace: v => s(v).trim(), trim: (v, c) => s(v).replace(new RegExp(`^[${c}]+|[${c}]+$`, 'g'), ''), trimprefix: (v, p) => s(v).startsWith(p) ? s(v).slice(p.length) : s(v), trimsuffix: (v, p) => s(v).endsWith(p) ? s(v).slice(0, -p.length) : s(v),
    replace: (v, a, b) => (/^\/.*\/$/.test(a) ? s(v).replace(new RegExp(a.slice(1, -1), 'g'), b) : s(v).split(a).join(b)),
    split: (sep, v) => s(v).split(sep), join: (sep, v) => list(v).map(s).join(sep), substr: (v, o, l) => s(v).substr(o, l < 0 ? undefined : l),
    format: (f, ...a) => { let k = 0; return s(f).replace(/%[sdv%]/g, m => (m === '%%' ? '%' : s(a[k++]))); },
    length: v => (typeof v === 'string' ? v.length : list(v).length), keys: v => (isObj(v) ? Object.keys(v).sort() : UNKNOWN), values: v => list(v),
    contains: (l, v) => list(l).some(x => JSON.stringify(x) === JSON.stringify(v)), lookup: (m, k, d) => (isObj(m) && k in m ? m[k] : d === undefined ? UNKNOWN : d),
    element: (l, k) => list(l)[k % Math.max(1, list(l).length)], index: (l, v) => list(l).findIndex(x => JSON.stringify(x) === JSON.stringify(v)),
    concat: (...ls) => ls.flatMap(list), merge: (...os) => Object.assign({}, ...os.filter(isObj)), flatten: v => list(v).flat(Infinity), compact: v => list(v).filter(x => x != null && x !== ''),
    distinct: v => [...new Map(list(v).map(x => [JSON.stringify(x), x])).values()], tolist: v => list(v), toset: v => [...new Map(list(v).map(x => [JSON.stringify(x), x])).values()], tomap: v => v,
    tostring: v => (v == null ? null : s(v)), tonumber: v => Number(v), tobool: v => v === true || v === 'true',
    coalesce: (...a) => a.find(x => x != null && x !== '') ?? null, coalescelist: (...a) => a.find(x => list(x).length) ?? [],
    min: (...a) => Math.min(...a.map(Number)), max: (...a) => Math.max(...a.map(Number)), abs: v => Math.abs(v), ceil: v => Math.ceil(v), floor: v => Math.floor(v),
    slice: (l, a, b) => list(l).slice(a, b), reverse: v => [...list(v)].reverse(), sort: v => [...list(v)].map(s).sort(), range: (...a) => { const [lo, hi, st] = a.length === 1 ? [0, a[0], 1] : [a[0], a[1], a[2] ?? 1]; const o = []; for (let x = lo; st > 0 ? x < hi : x > hi; x += st) o.push(x); return o; },
    setproduct: (...ls) => ls.map(list).reduce<Value[][]>((acc, l) => acc.flatMap(a => l.map(x => [...a, x])), [[]]),
    zipmap: (k, v) => Object.fromEntries(list(k).map((x, i) => [s(x), list(v)[i]])), jsonencode: v => JSON.stringify(v), base64encode: v => btoa(String.fromCharCode(...new TextEncoder().encode(s(v)))),
    startswith: (v, p) => s(v).startsWith(p), endswith: (v, p) => s(v).endsWith(p), regex: () => UNKNOWN, cidrsubnet: () => UNKNOWN,
  };
  const f = F[n.fn];
  if (!f) return UNKNOWN;   // a function that reads files, the clock or the cloud
  try { return f(...args); } catch { return UNKNOWN; }
}

/** A value as one line of text for a table: a string as it is, anything else as JSON; unknown as null. */
export const show = (v: Value): string | null => (v === UNKNOWN || v == null ? null : typeof v === 'string' ? v : JSON.stringify(v));
