# Write an open view, for agents

A view is one `.view.tsx` file that draws other files. It runs in a closed page: no web, no disk, no storage. It gets rows from its readers and draws them with React.

```tsx
import { defineView, open, sql, useQuery } from '@openview/react';
import { markdown } from '@openview/markdown';
import Task from './task.view';

export default defineView({
  title: 'Open tasks',
  readers: { tasks: markdown('../data/tasks', { ending: '.task.md' }) },
}, function OpenTasks() {
  const { rows, loading, error } = useQuery(sql`SELECT file, title, due FROM tasks WHERE status <> 'done' ORDER BY due NULLS LAST`);
  if (error) return <p>{error}</p>;
  if (loading) return null;
  if (!rows.length) return <p>No open tasks.</p>;
  return <ul>{rows.map(t => <li key={t.file}><button onClick={() => open(Task, { file: t.file })}>{t.title}</button> {t.due ?? 'no due date'}</li>)}</ul>;
});
```

## Before you write

1. Read some of the files that the view will draw. Use the fields and the values that are there; do not guess them.
2. Look at the views and components that the project has, and use them.

## The declaration

The first argument of `defineView` is read without running the view, so write it out in full: no variables, no spread, no shorthand, no `${}`.

- `title`: needed.
- `readers`: a name → where its rows come from. The name is the table in SQL: small letters, digits and `_`.
- `writers`: a name → what can change files. Leave it out when the view only reads.
- `needs`: what the view must be given, each with a few words, such as `{ file: 'the file of a task' }`. Such a view opens only from another view.

Paths begin at the folder of the view file. Folders below are read too. `node_modules` and names that start with a dot are not.

| import | what it gives |
|---|---|
| `markdown(folder, { ending, body })` from `@openview/markdown` | One row for each Markdown file with a YAML heading: `file`, and each field. `body: true` adds the text below the heading as `body`. |
| `files(folder)` from `@openview/files` | One row for each file: `file` and `name`. For pictures and videos; `useFile(file)` shows one. |
| `read_csv(files, options)`, and `read_json`, `read_parquet`, `read_xlsx`, `read_yaml`, `read_avro`, `read_text`, `sqlite_scan(file, table)` from `@openview/duckdb` | The read functions of DuckDB, with their own names and options. `files` is one path or a list; `*` is any name and `**` any folders: `read_csv('../data/*.csv', { filename: true })`. |
| `kubernetes(folder, table, { clusters: { prod: 'clusters/prod' } })` from `@openview/kubernetes` | One table of a GitOps repository that Flux applies: `workloads`, `routes`, `env`, `secrets`, `releases` and more. Kustomize and Helm run inside the page. |
| `code(folder, table)` from `@openview/code` | One table of the TypeScript and JavaScript in a folder, or in a list of folders: `files`, `routes`, `urls`. |
| `terraform(folder, table)` from `@openview/terraform` | One table of a Terraform folder: `resources`, `attributes`, `links`, `modules`, `ids` and more. Nothing is planned or applied. |
| `dreamteamer(folder)` from `@openview/dreamteamer` | A writer for the records of a dreamteamer project. |

## What a view can import

Its own files (`./`, `../`: `.tsx`, `.ts`, `.jsx`, `.js`, `.css`, `.json`), `react`, `@openview/react`, and the readers and writers above. **No other npm package.** To use a component library such as shadcn/ui, copy the component into the project, and keep the CSS as a file. [The example](https://github.com/gilnimer/openview/tree/main/examples/records) does this.

## Questions

- One `SELECT` (or `WITH … SELECT`) in the SQL of DuckDB, over the names in `readers`. At most 5000 rows: count, group or `LIMIT` when there can be more.
- Write a value as `${value}`. It is never read as SQL. A piece of SQL is `` sql`…` `` inside another one.
- A date comes as the text `2026-03-05`, a list as an array, an empty field as `null`. Compare with today as `${today()}::DATE`.
- A field with many values is a list: `list_contains(tags, 'x')`, `unnest(tags)`.
- Every question can be loading or have an error. Show the error. When a file changes, the question is asked again by itself.

## Changes

```tsx
const change = useWriter('tasks');
change.mutate(task.file, { status: { from: task.status, to: 'done' } });
change.create({ title: 'Buy a tree', status: 'to-do' });
```

`from` is the value that the view shows now. `create` makes a new file from its fields; the writer chooses the name, and the answer has it as `file`. A person allows changes and new files apart. A view cannot remove a file. When `change.ready` is false, disable the control and show `change.why`. Do not change the drawing yourself: the rows are read again from the file. Change something only after a click of a person. A `<form>` does not submit in the closed page: use `onClick`, and `onKeyDown` for Enter.

## Look

Use the colours of the software around the view, so it fits light and dark: `--ov-text`, `--ov-quiet`, `--ov-back`, `--ov-raised`, `--ov-line`, `--ov-accent`, `--ov-good`, `--ov-warn`, `--ov-bad`, `--ov-font`, `--ov-font-fixed`. Pictures and fonts from the web do not load.

## Be honest

Each fact leads back to its file. Say what is missing: an empty field, a value that you did not expect, rows that are not shown. Keep what you conclude apart from what the files say.

## Check it

1. Types: `npm install --save-dev typescript @openview/react @openview/markdown`, a `tsconfig.json` with `"module": "esnext"`, `"moduleResolution": "bundler"`, `"jsx": "react-jsx"`, `"strict": true` and `"noEmit": true`, then `npx tsc`.
2. Types do not show that it draws. Open it in VS Code or Chrome, or ask the person to open it and to tell you what it says. An error in the view is written on the page, and so is each file that could not be read.

Open View is not installed on this computer? Follow <https://raw.githubusercontent.com/gilnimer/openview/main/SETUP.md>.
