// What a view imports. It says what to list; the engine runs the reader.
/** Each file in a folder, and in the folders below it, as a row: `file`, and `name`, its path from that folder. It reads
 *  no content: useFile(file) gets that. The folder is written from the view file. */
export const files = (folder: string) => ({ reader: '@openview/files', call: 'files', args: [folder] as unknown[] });
