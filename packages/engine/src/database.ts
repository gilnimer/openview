// The questions of a view, answered. DuckDB runs in a worker that reaches no network and no file, and a question sees
// only the tables it is given. The same database runs in every software, so a view gets the same answer everywhere.
import * as duckdb from '@duckdb/duckdb-wasm';
import { checkTables } from './allowed.ts';
import type { Column, Row, Rows, Type } from './types.ts';

const MOST = 5000;   // rows of one answer
const DUCK: Record<Type, string> = { text: 'VARCHAR', integer: 'BIGINT', number: 'DOUBLE', 'yes-no': 'BOOLEAN', date: 'DATE', time: 'TIMESTAMP', json: 'JSON' };
const typeOf = (c: Column) => DUCK[c.type] + (c.list ? '[]' : '');
function typeFrom(duck: string): { type: Type; list?: boolean } | null {
  const t = duck.toUpperCase();
  if (/^(BLOB|BIT)/.test(t)) return null;
  if (t.endsWith('[]')) { const item = typeFrom(t.slice(0, -2)); return item && !item.list && item.type !== 'json' ? { type: item.type, list: true } : { type: 'json' }; }
  if (/^(STRUCT|MAP|JSON|UNION|LIST)\b/.test(t) || t.endsWith(']')) return { type: 'json' };
  if (/^U?(TINY|SMALL|BIG)?INT(EGER)?$/.test(t)) return { type: 'integer' };
  if (/^(U?HUGEINT|FLOAT|DOUBLE|DECIMAL)/.test(t)) return { type: 'number' };
  if (t === 'BOOLEAN') return { type: 'yes-no' };
  if (t === 'DATE') return { type: 'date' };
  if (t.startsWith('TIMESTAMP')) return { type: 'time' };
  return { type: 'text' };
}

const name = (id: string) => '"' + id.replace(/"/g, '""') + '"';
const text = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** A time as the database keeps it, in UTC. A time with no zone is read as UTC. */
function utc(v: string): string {
  const t = v.replace(' ', 'T'), at = new Date(/^\d{4}-\d{2}-\d{2}$/.test(t) ? t : /(Z|[+-]\d{2}:?\d{2})$/i.test(t) ? t : t + 'Z');
  if (Number.isNaN(+at)) throw new Error(`${v} is not a time`);
  return at.toISOString().slice(0, -1);
}
function cell(v: unknown, c: Column): unknown {
  if (v == null) return null;
  if (c.list) return (v as unknown[]).map(x => cell(x, { ...c, list: false }));
  return c.type === 'time' ? utc(String(v)) : c.type === 'text' ? String(v) : v;
}

/** The question with each $name replaced by its value. Text in quotes and comments stays as it is. */
function bind(sql: string, values: Row): string {
  return sql.replace(/'(?:[^']|'')*'|"(?:[^"]|"")*"|--[^\n]*|\/\*[\s\S]*?\*\/|\$([a-zA-Z_]\w*)/g, (all, key) => {
    if (!key) return all;
    if (!(key in values)) throw new Error(`the question names $${key}, and it has no such value. Write a value as \${…}`);
    const v = values[key];
    if (v == null) return 'NULL';
    if (typeof v === 'boolean') return String(v);
    if (typeof v === 'number') return `CAST(${v} AS ${Number.isInteger(v) ? 'BIGINT' : 'DOUBLE'})`;
    return `CAST(${text(String(v))} AS VARCHAR)`;
  });
}
const firstWord = (sql: string) => (/^[A-Za-z]+/.exec(sql.replace(/^(\s+|--[^\n]*(\n|$)|\/\*[\s\S]*?\*\/|\()+/, ''))?.[0] ?? '').toUpperCase();

export type Database = {
  ask(sql: string, values: Row, tables: Record<string, Rows>): Promise<{ columns: Column[]; rows: Row[] }>;
  /** the files changed: drop the tables that were made from them */
  forget(): Promise<void>;
  close(): Promise<void>;
};

export async function startDatabase(assets: { worker: string; wasm: Uint8Array; json: Uint8Array }): Promise<Database> {
  const url = URL.createObjectURL(new Blob([assets.worker], { type: 'text/javascript' }));
  const worker = new Worker(url);
  worker.postMessage({ openview: { wasm: assets.wasm, json: assets.json } });
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
  await db.instantiate('https://openview/duckdb.wasm');   // the worker answers this from the message above
  URL.revokeObjectURL(url);
  const main = await db.connect();
  await main.query('LOAD json');

  let made = new Map<Rows, string>(), count = 0, last: Promise<unknown> = Promise.resolve();
  // one thing at a time: the worker has one thread, and a table is dropped only between questions
  const inLine = <T>(f: () => Promise<T>): Promise<T> => { const r = last.then(f, f); last = r.catch(() => {}); return r; };

  async function load(t: Rows): Promise<string> {
    const have = made.get(t);
    if (have) return have;
    const table = `t${++count}`, file = `${table}.json`;
    if (!t.columns.length) await main.query(`CREATE TABLE ${table} (nothing VARCHAR)`);
    else if (!t.rows.length) await main.query(`CREATE TABLE ${table} (${t.columns.map(c => `${name(c.name)} ${typeOf(c)}`).join(', ')})`);
    else {
      await db.registerFileText(file, t.rows.map(r => JSON.stringify(Object.fromEntries(t.columns.map(c => [c.name, cell(r[c.name], c)])))).join('\n'));
      try { await main.query(`CREATE TABLE ${table} AS SELECT * FROM read_json(${text(file)}, format = 'newline_delimited', maximum_object_size = 67108864, columns = {${t.columns.map(c => `${text(c.name)}: ${text(typeOf(c))}`).join(', ')}})`); }
      finally { await db.dropFile(file); }
    }
    made.set(t, table);
    return table;
  }

  return {
    ask: (sql, values, tables) => inLine(async () => {
      const word = firstWord(sql);
      if (word !== 'SELECT' && word !== 'WITH') throw new Error(`a question is one SELECT, not ${word || 'empty'}`);
      const asked = `(${bind(sql.replace(/;\s*$/, ''), values)}\n)`;
      const parsed = (await main.query(`SELECT CAST(json_serialize_sql(${text(`SELECT * FROM ${asked} AS r`)}) AS VARCHAR) AS j`)).toArray()[0];
      checkTables(JSON.parse(String(parsed.j)), Object.keys(tables));
      const names: [string, string][] = [];
      for (const [k, t] of Object.entries(tables)) names.push([k, await load(t)]);
      const c = await db.connect();
      try {
        for (const [k, table] of names) await c.query(`CREATE TEMP VIEW ${name(k)} AS SELECT * FROM ${table}`);
        const types = (await c.query(`DESCRIBE SELECT * FROM ${asked}`)).toArray().map((r: any) => r.toJSON());
        const columns = types.map((t: any): Column => {
          const type = typeFrom(t.column_type);
          if (!type) throw new Error(`the column ${t.column_name} is ${t.column_type}, and a view cannot draw that`);
          return { name: t.column_name, ...type };
        });
        if (new Set(columns.map(x => x.name)).size !== columns.length) throw new Error('two columns of the answer have the same name');
        const rows = (await c.query(`SELECT CAST(to_json(r) AS VARCHAR) AS j FROM ${asked} AS r LIMIT ${MOST + 1}`)).toArray().map((r: any) => JSON.parse(String(r.j)));
        if (rows.length > MOST) throw new Error(`the answer has more than ${MOST} rows. Count or group them, or add a LIMIT`);
        return { columns, rows };
      } finally { await c.close(); }
    }),
    forget: () => inLine(async () => { const old = [...made.values()]; made = new Map(); for (const t of old) await main.query(`DROP TABLE ${t}`); }),
    close: async () => { await db.terminate(); },
  };
}
