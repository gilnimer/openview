// For software that runs in Node: starts the command for one message.
import { spawn } from 'node:child_process';
import { pack, unpack } from './frames.ts';
import type { Answer, Message } from './messages.ts';

export async function start(m: Message, o: { /** the program that runs JavaScript */ node: string; /** openview-dreamteamer.mjs */ command: string; /** the folders it may change */ folders: string[]; env?: NodeJS.ProcessEnv }): Promise<Extract<Answer, { done: true }>> {
  const p = spawn(o.node, [o.command, 'run', ...o.folders], { env: o.env, stdio: ['pipe', 'pipe', 'pipe'], timeout: 20_000 });
  let wrong = '';
  p.stderr.on('data', d => { wrong += d; });
  p.stdin.on('error', () => {});   // it ended before it read the message: `error` or the empty answer says why
  p.stdin.end(pack(m));
  const failed = new Promise<never>((_, no) => p.once('error', no));
  const a: Answer = await Promise.race([unpack(p.stdout), failed]).catch(e => { throw new Error(`the dreamteamer writer gave no answer. ${wrong.trim() || e.message}`); });
  if ('says' in a) throw new Error(a.says);
  return a;
}
