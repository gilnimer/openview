// The reader itself: it finds the files. DuckDB, which is in the engine, reads them.
import type { FromDuckDB, Reader, ReaderContext } from '@openview/engine';
import type { Options, Paths } from './index.ts';

/** `*` and `?` stay in one folder, `**` goes through any number of them. */
const pattern = (p: string) => new RegExp('^' + p.split('/').map(s => (s === '**' ? '(?:.*/)?' : s.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]') + '/')).join('').replace(/\/$/, '') + '$');
async function find({ files, path }: ReaderContext, written: Paths): Promise<{ file: string; bytes: Uint8Array }[]> {
  const out = new Set<string>();
  for (const w of [written].flat()) {
    if (typeof w !== 'string') throw new Error('files are named as text');
    const at = path(w);
    if (!/[*?]/.test(at)) { out.add(at); continue; }
    const folder = at.slice(0, at.search(/[*?]/)).replace(/\/[^/]*$/, '') || '/', all = await files.list(folder);
    if (!all) throw new Error(`There is no folder ${folder}`);
    const is = pattern(at), found = all.filter(f => is.test(f)).sort();
    if (!found.length) throw new Error(`There is no file ${at}`);
    for (const f of found) out.add(f);
  }
  return Promise.all([...out].map(async file => { const bytes = await files.bytes(file); if (!bytes) throw new Error(`There is no file ${file}`); return { file, bytes }; }));
}
const read = (call: string, needs?: string) => async (c: ReaderContext, files: Paths, options: Options = {}): Promise<FromDuckDB> => ({ duckdb: call, needs, files: await find(c, files), options, gaps: [] });

export const duckdb: Reader = {
  name: '@openview/duckdb',
  read: {
    read_csv: read('read_csv'), read_text: read('read_text'), read_json: read('read_json', 'json'), read_parquet: read('read_parquet', 'parquet'),
    read_xlsx: read('read_xlsx', 'excel'), read_yaml: read('read_yaml', 'yaml'), read_avro: read('read_avro', 'avro'),
    async sqlite_scan(c, file: string, table: string) {
      if (typeof table !== 'string') throw new Error('sqlite_scan() needs the name of a table: sqlite_scan(file, table)');
      return { duckdb: 'sqlite_scan', needs: 'sqlite_scanner', files: await find(c, file), given: [table], options: {}, gaps: [] };
    },
  },
};
