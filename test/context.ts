// What a reader gets from the engine, for a test that has no engine: files by their path, and a view in /views.
import type { ReaderContext } from '../packages/engine/src/types.ts';
import { resolve } from '../packages/engine/src/paths.ts';

export const contextOf = (files: Partial<ReaderContext['files']>): ReaderContext => ({
  files: { read: async () => null, bytes: async () => null, list: async () => null, ...files }, path: written => resolve('/views', written),
  once: (_, make) => make(), program: async name => { throw new Error(`there is no program ${name} here`); },
});
/** The files of a test, by their path. */
export const contextWith = (texts: Record<string, string>) => contextOf({ read: async p => texts[p] ?? null, list: async d => { const f = Object.keys(texts).filter(x => x.startsWith(d + '/')); return f.length ? f : null; } });
