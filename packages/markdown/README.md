# @openview/markdown

A reader for [Open View](https://github.com/gilnimer/openview): a folder of Markdown files with a YAML heading, one row for each file.

```tsx
import { markdown } from '@openview/markdown';

readers: { tasks: markdown('../data/tasks', { ending: '.task.md', body: true }) }
```

This file is then one row, with the columns `file`, `title`, `due` and `body`:

```md
---
title: Sign the lease
due: 2026-11-30
---
Both sides signed.
```

| option | what it does |
|---|---|
| `ending` | Takes only the files with this ending. Without it: `.md`. |
| `body` | Adds the text below the heading as the column `body`. |

The folder is written from the view file, and the folders below it are read too. A field gets the type that fits most of its values: a whole number, a number, yes or no, a date, a time, or text. What does not fit, and each file that cannot be read, is named next to the view.

The software that shows the view has this package inside. Install it only so that your editor knows the types: `npm install --save-dev @openview/markdown`.

