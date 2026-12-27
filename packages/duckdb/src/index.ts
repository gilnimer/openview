// What a view imports: the read functions of DuckDB, by their own names. Each one says what to read; the engine reads it.
/** The options of the DuckDB function, by their own names, such as { delim: ';', header: true } */
export type Options = Record<string, unknown>;
/** One file or several, written from the view file. `*` stands for any name, and `**` for any folders. */
export type Paths = string | string[];
const ask = (call: string) => (files: Paths, options: Options = {}) => ({ reader: '@openview/duckdb', call, args: [files, options] as unknown[] });

/** CSV and other text in columns: https://duckdb.org/docs/stable/data/csv/overview */
export const read_csv = ask('read_csv');
/** JSON, also with one object on each line: https://duckdb.org/docs/stable/data/json/overview */
export const read_json = ask('read_json');
/** Parquet: https://duckdb.org/docs/stable/data/parquet/overview */
export const read_parquet = ask('read_parquet');
/** One sheet of an Excel .xlsx file: https://duckdb.org/docs/stable/core_extensions/excel */
export const read_xlsx = ask('read_xlsx');
/** YAML, one row for each document: https://duckdb.org/community_extensions/extensions/yaml */
export const read_yaml = ask('read_yaml');
/** Avro: https://duckdb.org/docs/stable/core_extensions/avro */
export const read_avro = ask('read_avro');
/** Any text file, one row each: filename, content, size, last_modified */
export const read_text = ask('read_text');
/** One table of a SQLite file: https://duckdb.org/docs/stable/core_extensions/sqlite */
export const sqlite_scan = (file: string, table: string) => ({ reader: '@openview/duckdb', call: 'sqlite_scan', args: [file, table] as unknown[] });
