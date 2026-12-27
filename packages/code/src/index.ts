// What a view imports. It says which table to read; the engine runs the reader.
import type { CodeTable } from './tables.ts';

/** One table of the TypeScript and JavaScript in a folder, or in a list of folders, read from the text: nothing runs, and types are not checked. A folder is
 *  written from the view file. The tables: files, routes, urls. The README has the columns of each. */
export const code = (folder: string | string[], table: CodeTable) => ({ reader: '@openview/code', call: 'code', args: [folder, table] as unknown[] });
