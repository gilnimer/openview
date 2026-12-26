// What a view imports. It says what to read; the engine runs the reader.
export type Options = {
  /** only the files whose name ends with this, such as '.task.md' */
  ending?: string;
  /** add the text under the heading as the column `body` */
  body?: boolean;
};
/** Each Markdown file in a folder as a row: `file`, and the fields of its YAML heading as they are.
 *  The folder is written from the view file. Read only. */
export const markdown = (folder: string, options: Options = {}) => ({ reader: '@openview/markdown', call: 'markdown', args: [folder, options] as unknown[] });
