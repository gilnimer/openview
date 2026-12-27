# The example: an office move

Seven tasks and three people, each a Markdown file in [`data`](data), and three views that draw them. The people are invented.

| view | what it shows |
|---|---|
| [`board.view.tsx`](views/board.view.tsx) | The tasks as cards, by status. A click opens one. |
| [`tasks.view.tsx`](views/tasks.view.tsx) | The tasks as a table. Change who does a task and how far it is, or add a task. |
| [`task.view.tsx`](views/task.view.tsx) | One task. The board opens it. |

In the main folder, `npm install` and `npm run example` show the board in a browser. The table can change files in VS Code and Chrome.

## The components

[`parts/ui`](parts/ui) has components of [shadcn/ui](https://ui.shadcn.com) (MIT), copied and made smaller: a view imports no npm package, so they use only React. Their colours come from the software that shows the view, so they fit light, dark and the theme of VS Code.

Tailwind makes their CSS. The result, `parts/ui/styles.css`, is kept in git, so a view opens without a build. After you use a new class:

```sh
npm run styles -w example-records
```

The records are those of a [dreamteamer](https://www.npmjs.com/package/dreamteamer) project, with their fields in [`modules/default/collections`](modules/default/collections).
