// What the command `openview-dreamteamer run` gets and gives: one message in, one answer out.
import type { Change, Fields } from '@openview/engine';

export type Message = { is: 'ready'; folder: string } | { is: 'mutate'; folder: string; file: string; change: Change } | { is: 'create'; folder: string; fields: Fields };
/** `file` is the new file of a `create`. `says` is there when it refused, and then nothing was written. */
export type Answer = { done: true; file?: string } | { says: string };
/** The name of the command for Chrome. */
export const HOST = 'openview.dreamteamer';
