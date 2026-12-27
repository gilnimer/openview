# @openview/duckdb

A reader for [Open View](https://github.com/gilnimer/openview): the files that DuckDB reads. Each function has the name and the options that it has in DuckDB.

```tsx
import { read_csv, read_xlsx } from '@openview/duckdb';

readers: {
  sales: read_csv('../data/sales-*.csv', { filename: true }),
  plan: read_xlsx('../data/plan.xlsx', { sheet: 'Q1' }),
}
```

| function | files |
|---|---|
| [`read_csv`](https://duckdb.org/docs/stable/data/csv/overview) | CSV, TSV and other text in columns |
| [`read_json`](https://duckdb.org/docs/stable/data/json/overview) | JSON, also with one object on each line |
| [`read_parquet`](https://duckdb.org/docs/stable/data/parquet/overview) | Parquet |
| [`read_xlsx`](https://duckdb.org/docs/stable/core_extensions/excel) | one sheet of an Excel `.xlsx` file |
| [`read_yaml`](https://duckdb.org/community_extensions/extensions/yaml) | YAML |
| [`read_avro`](https://duckdb.org/docs/stable/core_extensions/avro) | Avro |
| [`read_text`](https://duckdb.org/docs/stable/guides/file_formats/read_file) | any text file, one row each |
| [`sqlite_scan(file, table)`](https://duckdb.org/docs/stable/core_extensions/sqlite) | one table of a SQLite file |

A path is one file, or a list. `*` is any name, and `**` is any folders. A file from the web does not load, and files for maps (the `spatial` part of DuckDB) are not in: that part alone is 28 MB.

The folder is written from the view file. The software that shows the view has this package inside. Install it only so that your editor knows the types: `npm install --save-dev @openview/duckdb`.
