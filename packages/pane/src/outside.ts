// Outside the page: gives it the files of this software, and hears what the view asks for.
import type { Files, Look, State } from '@openview/engine';
import type { Assets, FromPage, Port, ToPage } from './messages.ts';

export type OutsideOptions = {
  port: Port; file: string; values?: Record<string, unknown>; files: Files; look?: Look; assets?: Assets;
  onOpen(view: { file: string; values: Record<string, unknown> }): void;
  onState?(state: State): void;
};

export function servePane({ port, file, values = {}, files, look, assets, onOpen, onState }: OutsideOptions) {
  const send = (m: ToPage) => port.send(m);
  let stop: (() => void) | undefined;
  port.hear((m: FromPage) => {
    if (m?.pane !== 1) return;
    if (m.is === 'ready') { send({ pane: 1, is: 'open', file, values, look, assets }); stop ??= files.watch?.(paths => send({ pane: 1, is: 'changed', paths })); }
    else if (m.is === 'read' || m.is === 'list') files[m.is](m.path).then(value => send({ pane: 1, is: 'answer', id: m.id, value }), e => send({ pane: 1, is: 'answer', id: m.id, failed: String(e.message ?? e) }));
    else if (m.is === 'view') onOpen({ file: m.file, values: m.values });
    else if (m.is === 'state') onState?.(m.state);
  });
  return { look(l: Look) { look = l; send({ pane: 1, is: 'look', look: l }); }, close() { stop?.(); } };
}
