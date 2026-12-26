# @openview/markdown

A reader for [Open View](https://github.com/gilnimer/openview): a folder of Markdown files with a YAML heading, one row for each file.

```tsx
import { markdown } from '@openview/markdown';

readers: { tasks: markdown('../data/tasks', { ending: '.task.md', body: true }) }
```

The folder is written from the view file. Each row has `file` and the fields of the heading. `ending` takes only the files with that ending. `body` adds the text below the heading as a column.
