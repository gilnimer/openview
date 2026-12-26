// What the command `openview-dreamteamer run` gets and gives: one message in, one answer out.
import type { Change } from '@openview/engine';

export type Message = { is: 'ready'; folder: string } | { is: 'mutate'; folder: string; file: string; change: Change };
/** `says` is there when it refused, and then nothing was written. */
export type Answer = { done: true } | { says: string };
/** The name of the command for Chrome. */
export const HOST = 'openview.dreamteamer';
