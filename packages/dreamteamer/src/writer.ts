// The writer that the engine gets. A web page cannot start a program, so the software gives a way to do it.
import type { Writer } from '@openview/engine';
import type { Message } from './messages.ts';

/** `run` gives one message to the command and its answer back, and rejects with what the command says when it refuses. */
export const dreamteamer = (run: (m: Message) => Promise<unknown>): Writer => ({
  name: '@openview/dreamteamer',
  write: {
    dreamteamer({ path }, folder: string) {
      const at = path(folder);
      return { ready: () => run({ is: 'ready', folder: at }), mutate: (file, change) => run({ is: 'mutate', folder: at, file, change }), create: fields => run({ is: 'create', folder: at, fields }) as Promise<{ file: string }> };
    },
  },
});
