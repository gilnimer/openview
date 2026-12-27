# @openview/engine

Shows an [open view](https://github.com/gilnimer/openview). For people who put views inside their own software. To write a view, you need [`@openview/react`](https://www.npmjs.com/package/@openview/react).

```sh
npm install @openview/engine @openview/react @openview/markdown
```
```ts
import { startEngine } from '@openview/engine';
import { react } from '@openview/react/framework';
import { markdown } from '@openview/markdown/reader';
import { duckdb } from '@openview/duckdb/reader';

const engine = await startEngine({ host: 'page', frameworks: [react], readers: [markdown, duckdb], assets: { worker, wasm, json, parts } });
engine.open({ file: '/views/board.view.tsx', values: {}, files, element });
```

The assets are `@openview/engine/worker.js` (as text), `duckdb.wasm` and `json.wasm` (as bytes). `parts` has the formats that DuckDB keeps apart, as bytes by name: `PARTS` in `@openview/engine/parts` lists them, and each is `<name>.wasm`. A format that you leave out gives an error that names it. `files` says how your software reads files: `read`, `bytes`, `list`, and `watch` when it can tell what changed. [A plain web page](https://github.com/gilnimer/openview/blob/main/apps/page/src/page.ts) is the smallest full example.

Software with keys of its own gets none while a view has the focus. Give `onKey` to `open`, and it gets each key that a person pressed there and that the view did not use. The code of a view cannot make such a key.

The engine runs each view in a closed frame. The view gets only the rows of the readers that it names, and changes files only through a writer, after a person allows it.
