// What a view imports. It says where to write; the writer stays outside the view.
/** Changes the fields of the records of one collection in a dreamteamer project. The folder is the one that holds the
 *  records, written from the view file. It makes no new record and removes none. */
export const dreamteamer = (folder: string) => ({ writer: '@openview/dreamteamer', call: 'dreamteamer', args: [folder] as unknown[] });
