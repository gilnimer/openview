// The questions of a view, answered. DuckDB runs in a worker that reaches no network and no file, and a question sees
// only the tables it is given. The same database runs in every software, so a view gets the same answer everywhere.
import * as duckdb from '@duckdb/duckdb-wasm';
import { checkTables } from './allowed.ts';
import type { Column, FromDuckDB, Row, Rows, Type } from './types.ts';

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

/** The functions that take one file and not a list. */
const ONE = new Set(['read_xlsx', 'sqlite_scan']);
/** The parts that come from the community of DuckDB, and have its signature. */
const COMMUNITY = new Set(['yaml']);
/** A value of an option, as SQL. */
function literal(v: unknown): string {
  if (typeof v === 'string') return text(v);
  if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) return String(v);
  if (Array.isArray(v)) return `[${v.map(literal).join(', ')}]`;
  if (v && typeof v === 'object') return `{${Object.entries(v).map(([k, x]) => `${text(k)}: ${literal(x)}`).join(', ')}}`;
  throw new Error(`${v} cannot be the value of an option`);
}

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

export type Assets = { worker: string; wasm: Uint8Array; json: Uint8Array; parts?: Record<string, Uint8Array> };
export type Database = {
  ask(sql: string, values: Row, tables: Record<string, Rows | FromDuckDB>): Promise<{ columns: Column[]; rows: Row[] }>;
  /** the files changed: drop the tables that were made from them */
  forget(): Promise<void>;
  close(): Promise<void>;
};

export async function startDatabase(assets: Assets): Promise<Database> {
  const url = URL.createObjectURL(new Blob([assets.worker], { type: 'text/javascript' }));
  const worker = new Worker(url);
  worker.postMessage({ openview: { wasm: assets.wasm, parts: { ...assets.parts, json: assets.json } } });
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
  await db.instantiate('https://openview/duckdb.wasm');   // the worker answers this from the message above
  URL.revokeObjectURL(url);
  const main = await db.connect();
  await main.query('LOAD json');

  const loaded = new Set(['json']);
  let made = new Map<Rows | FromDuckDB, string>(), count = 0, last: Promise<unknown> = Promise.resolve();
  // one thing at a time: the worker has one thread, and a table is dropped only between questions
  const inLine = <T>(f: () => Promise<T>): Promise<T> => { const r = last.then(f, f); last = r.catch(() => {}); return r; };

  /** DuckDB reads the files itself. They are here only while it does, and then they are a table like every other. */
  async function readFiles(t: FromDuckDB, table: string) {
    const says = `${t.duckdb}() of ${t.files.length === 1 ? t.files[0].file : `${t.files.length} files`}`;
    if (t.needs && !loaded.has(t.needs)) {
      if (!assets.parts?.[t.needs]) throw new Error(`${says} needs the part ${t.needs} of DuckDB, and this software does not have it`);
      if (COMMUNITY.has(t.needs)) await main.query(`INSTALL ${t.needs} FROM community`);
      await main.query(`LOAD ${t.needs}`); loaded.add(t.needs);
    }
    const options = Object.entries(t.options).map(([k, v]) => { if (!/^[a-z_]+$/i.test(k)) throw new Error(`${says}: ${k} is not the name of an option`); return `, ${k} = ${literal(v)}`; });
    const names = t.files.map(f => f.file), one = ONE.has(t.duckdb), beside = t.duckdb === 'sqlite_scan' ? [`${names[0]}-journal`, `${names[0]}-wal`] : [];
    if (one && names.length > 1) throw new Error(`${says}: it reads one file`);
    try {
      for (const f of t.files) await db.registerFileBuffer(f.file, f.bytes.slice());   // a copy: the worker keeps what it is given
      for (const f of beside) await db.registerFileBuffer(f, new Uint8Array());   // SQLite looks for changes that were not finished
      await main.query(`CREATE TABLE ${table} AS SELECT * FROM ${t.duckdb}(${[one ? text(names[0]) : literal(names), ...(t.given ?? []).map(text)].join(', ')}${options.join('')})`);
    } catch (e: any) { throw new Error(`${says}: ${e.message}`); }
    finally { for (const f of [...names, ...beside]) await db.dropFile(f).catch(() => {}); }
  }
  async function load(t: Rows | FromDuckDB): Promise<string> {
    const have = made.get(t);
    if (have) return have;
    const table = `t${++count}`, file = `${table}.json`;
    if ('duckdb' in t) { await readFiles(t, table); made.set(t, table); return table; }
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
