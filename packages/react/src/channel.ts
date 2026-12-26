// The one way out of the frame: messages to the engine, and its answers.
let count = 0, open = 0, timer: any;
const waiting = new Map<number, { ok(rows: unknown[]): void; no(e: Error): void }>();
const listeners = new Set<() => void>();

export const send = (m: Record<string, unknown>) => parent.postMessage({ openview: 1, ...m }, '*');
export function ask(question: { view: string; sql: string; values: Record<string, unknown> }): Promise<unknown[]> {
  const id = ++count; open++;
  return new Promise<unknown[]>((ok, no) => { waiting.set(id, { ok, no }); send({ is: 'question', id, ...question }); }).finally(() => { open--; });
}
/** Says that the view is drawn when no question is open for a moment. */
export function settled() { clearTimeout(timer); timer = setTimeout(() => { if (!open) send({ is: 'drawn' }); }, 30); }
export const onChange = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

addEventListener('message', e => {
  if (e.source !== parent || e.data?.openview !== 1) return;
  const m = e.data;
  if (m.is === 'changed') listeners.forEach(f => f());
  else if (m.is === 'rows') { const w = waiting.get(m.id); waiting.delete(m.id); m.failed ? w?.no(new Error(m.failed)) : w?.ok(m.rows); }
});
