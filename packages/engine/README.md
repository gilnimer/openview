# @openview/engine

Shows an [open view](https://github.com/gilnimer/openview). For people who put views inside their own software. To write a view, you need [`@openview/react`](https://www.npmjs.com/package/@openview/react).

```ts
import { startEngine } from '@openview/engine';
import { react } from '@openview/react/framework';
import { markdown } from '@openview/markdown/reader';

const engine = await startEngine({ host: 'page', frameworks: [react], readers: [markdown], assets: { worker, wasm, json } });
engine.open({ file: '/views/board.view.tsx', values: {}, files, element });
```

The assets are `@openview/engine/worker.js` (as text), `duckdb.wasm` and `json.wasm` (as bytes). `files` says how your software reads files. [A plain web page](https://github.com/gilnimer/openview/blob/main/apps/page/src/page.ts) is the smallest full example.
