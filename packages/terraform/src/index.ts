// What a view imports. It says which table to read; the engine runs the reader.
import type { TfTable } from './read.ts';

/** One table of a Terraform folder, read from its .tf and .tfvars files as they are written: nothing is planned or applied, and
 *  a value that looks like a secret by its name is never read. Each .tfvars file is an `env`. The folder is written from the
 *  view file. The tables: resources, attributes, references, links, modules, inputs, variables, values, outputs, providers,
 *  settings, locals, ids. The README has the columns of each. */
export const terraform = (folder: string, table: TfTable) => ({ reader: '@openview/terraform', call: 'terraform', args: [folder, table] as unknown[] });
