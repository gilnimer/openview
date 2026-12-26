// The reader itself, for the software that runs the engine.
import { parseDocument } from 'yaml';
import type { Column, Gap, Reader, Row, Type } from '../../engine/src/types.ts';
import type { Options } from './index.ts';

const HEADING = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)/m;

export const markdown: Reader = {
  name: '@openview/markdown',
  read: {
    async markdown({ files, path }, folder: string, options: Options = {}) {
      for (const k of Object.keys(options)) if (k !== 'ending' && k !== 'body') throw new Error(`markdown() has no option ${k}. It has: ending, body`);
      const at = path(folder), all = await files.list(at);
      if (!all) throw new Error(`There is no folder ${at}`);
      const gaps: Gap[] = [], rows: Row[] = [], names: string[] = [];
      const wanted = all.filter(f => f.endsWith(options.ending ?? '.md')).sort();
      const texts = await Promise.all(wanted.map(f => files.read(f)));
      wanted.forEach((file, i) => {
        const text = texts[i], m = text == null ? null : HEADING.exec(text);
        if (text == null) return gaps.push({ file, says: 'the file could not be read' });
        if (!m || m.index) return gaps.push({ file, says: 'it has no heading: the file starts with a line ---, then its fields, then a line ---' });
        const doc = parseDocument(m[1]), fields = doc.errors.length ? null : doc.toJS();
        if (doc.errors.length) return gaps.push({ file, says: `its heading is not correct YAML: ${doc.errors[0].message.split('\n')[0]}` });
        if (fields != null && (typeof fields !== 'object' || Array.isArray(fields))) return gaps.push({ file, says: 'its heading is not a list of fields' });
        const row: Row = { file };
        for (const [k, v] of Object.entries(fields ?? {})) {
          if (k === 'file' || (options.body && k === 'body')) { gaps.push({ file, says: `its field ${k} is left out: the reader uses that name` }); continue; }
          if (!names.includes(k)) names.push(k);
          row[k] = v === '' ? null : v;
        }
        if (options.body) row.body = text.slice(m[0].length).trim();
        rows.push(row);
      });
      const columns: Column[] = [{ name: 'file', type: 'text' }];
      for (const name of names) columns.push(column(name, rows, gaps));
      if (options.body) columns.push({ name: 'body', type: 'text' });
      return { columns, rows, gaps };
    },
  },
};

const DAY = /^\d{4}-\d{2}-\d{2}$/, TIME = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;
const real = (s: string) => !Number.isNaN(Date.parse(s.replace(' ', 'T')));
const FITS: [Type, (v: unknown) => boolean][] = [
  ['yes-no', v => typeof v === 'boolean'],
  ['integer', v => Number.isSafeInteger(v)],
  ['number', v => typeof v === 'number' && Number.isFinite(v)],
  ['date', v => typeof v === 'string' && DAY.test(v) && real(v)],
  ['time', v => typeof v === 'string' && (DAY.test(v) || TIME.test(v)) && real(v)],
];
const SAYS: Partial<Record<Type, string>> = { 'yes-no': 'yes or no', integer: 'a whole number', number: 'a number', date: 'a date', time: 'a time' };
/** The type that every value of a field has. When most values have one type and a few do not, the few are left out and
 *  named; when there is no such type, the values stay as text. */
function column(name: string, rows: Row[], gaps: Gap[]): Column {
  const there = rows.filter(r => r[name] != null), list = there.some(r => Array.isArray(r[name]));
  const items = (v: unknown) => (list ? (Array.isArray(v) ? v.filter(x => x != null) : [v]) : [v]);
  if (there.some(r => items(r[name]).some(x => typeof x === 'object'))) return { name, type: 'json' };
  // the type that fits the most values; of two that fit the same, the first, which says more
  let best: { type: Type; good: Set<Row> } | null = null;
  for (const [type, fits] of FITS) {
    const good = new Set(there.filter(r => items(r[name]).every(fits)));
    if (good.size > (best?.good.size ?? 0)) best = { type, good };
  }
  if (best && best.good.size * 2 > there.length && there.some(r => items(r[name]).length)) {
    const { type, good } = best;
    for (const r of there) if (!good.has(r)) { gaps.push({ file: String(r.file), says: `${name} is ${JSON.stringify(r[name])}. In most files it is ${SAYS[type]}, so it is shown as missing` }); r[name] = null; }
    if (list) for (const r of rows) if (r[name] != null) r[name] = items(r[name]);
    return { name, type, ...(list ? { list } : {}) };
  }
  if (list) for (const r of there) r[name] = items(r[name]).map(String);
  return { name, type: 'text', ...(list ? { list } : {}) };
}
