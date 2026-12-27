// openview-dreamteamer: the command.
import { answer } from './answer.ts';
import { pack, unpack } from './frames.ts';
import { browsers, remove, setup } from './setup.ts';

const [what, ...rest] = process.argv.slice(2);
if (what === 'run') {
  // the answer is all that may go to the output, so what a library prints goes to the errors
  const out = process.stdout.write.bind(process.stdout);
  process.stdout.write = process.stderr.write.bind(process.stderr) as typeof process.stdout.write;
  const a = await unpack(process.stdin).then(m => answer(m, rest)).then(file => ({ done: true, file }), e => ({ says: String(e.message ?? e) }));
  out(pack(a));
} else try {
  if (what === 'setup') console.log(`${rest[0]} can now start the writer. It may change:\n${rest.slice(1).map(f => '  ' + f).join('\n')}\nThis wrote:\n${setup(rest[0], rest.slice(1), import.meta.filename).map(f => '  ' + f).join('\n')}`);
  else if (what === 'remove') console.log(`Removed:\n${remove(rest[0]).map(f => '  ' + f).join('\n') || '  nothing: it was not set up'}`);
  else throw new Error(`openview-dreamteamer setup <browser> <folder> …    lets the Open View extension of a browser change records in these folders\nopenview-dreamteamer remove <browser>              takes that back\nopenview-dreamteamer run <folder> …                one message in, one answer out; other software starts this\nbrowsers: ${browsers.join(', ')}`);
} catch (e: any) { console.error(e.message); process.exitCode = 1; }
