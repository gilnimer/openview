# Changes

One version for all the packages and both extensions. Each has a git tag, such as `v0.1.0`. Before 1.0, a new middle number can change how a view is written; a new last number does not.

## 0.1.3

- A view makes new records: `useWriter('tasks').create({ title: 'Buy a tree' })`. The answer has the path of the new file. A person allows this apart from changes, also for a view that may change records already.
- Chrome: to make new records, take the newer command too: `npm install --global @openview/dreamteamer`. Changes work as before.
- For software that shows views: a writer can have `create`, and what does the work of a writer outside the page gives its answer back.
- The table of the example adds tasks.

## 0.1.2

- Chrome: the raw address of a view in a public repository on GitHub opens as its drawing. The view reads its own repository, and changes nothing. Chrome asks for the new permission.
- Chrome: the same for Bitbucket, also in private repositories, with the sign-in of the browser. A person turns it on in the options.
- A view reads the files that it imports, and the rows of its readers, at the same time and not one after the other.

## 0.1.1

- Reader `@openview/duckdb`: a view reads CSV, JSON, Parquet, Excel, YAML, Avro, SQLite and text files, with the read functions of DuckDB.
- Reader `@openview/terraform`: a Terraform folder as tables.
- Reader `@openview/kubernetes`: a GitOps repository as tables. Kustomize and Helm run inside the page.
- Reader `@openview/code`: the files, the routes and the addresses in the TypeScript and JavaScript of a folder.
- For software that shows views: `programs` has what a reader starts in a worker, and a reader can keep what several tables share, with `once`.
- For software that shows views: `assets.parts` has the formats that DuckDB keeps apart, and a reader can give files for DuckDB to read.
- VS Code: its keys, such as those for the list of files and for copy, work while a view has the focus. For software that shows views: `onKey`.
- `SETUP.md`: an agent, such as Claude Code, follows it and installs Open View for a person, step by step.
- Both extensions are files of each release on GitHub.
- Instructions for agents: `AGENTS.md` for this repository, and one in `@openview/react` for writing a view.
- The example is drawn with components of shadcn/ui.
- Every package, app and example has a README.

## 0.1.0

The first version.

- A `.view.tsx` file opens as its drawing in VS Code and in Chrome.
- `@openview/react` to write a view, and `@openview/engine` and `@openview/pane` to show views in other software.
- Readers: `@openview/markdown` for records, `@openview/files` for pictures and videos. Questions are SQL.
- Writer: `@openview/dreamteamer` changes records, after a person allows it.
- VS Code: a panel lists every view, and below each one the views it is made of. A view can read all the folders that are open in the window.
- Views open other views, name their tab, and know which software shows them.
