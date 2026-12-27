/** Class names as one text. It does not merge: when two classes set the same thing, change the component. */
export const cn = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');
