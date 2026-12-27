// The closed page: the engine. It has no files and no network; the page around it gives both the files and the database.
import { runPane } from '@openview/pane/inside';
import { react } from '@openview/react/framework';
import { code } from '@openview/code/reader';
import { duckdb } from '@openview/duckdb/reader';
import { kubernetes } from '@openview/kubernetes/reader';
import { terraform } from '@openview/terraform/reader';
import { files } from '@openview/files/reader';
import { markdown } from '@openview/markdown/reader';
import { dreamteamer } from '@openview/dreamteamer/writer';

runPane({
  port: { send: m => parent.postMessage(m, '*'), hear: f => addEventListener('message', e => { if (e.source === parent) f(e.data); }) },
  host: 'chrome', element: document.getElementById('view')!, frameworks: [react], readers: [markdown, files, duckdb, terraform, kubernetes, code], programs: ['kubernetes'], writers: run => [dreamteamer(m => run('@openview/dreamteamer', m))],
});
