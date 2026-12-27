# @openview/react

What you import to write an [open view](https://github.com/gilnimer/openview): a file that draws other files.

```sh
npm install --save-dev @openview/react @openview/markdown
```

`tasks.view.tsx`:

```tsx
import { defineView, sql, useQuery } from '@openview/react';
import { markdown } from '@openview/markdown';

export default defineView({
  title: 'Open tasks',
  readers: { tasks: markdown('./tasks') },
}, function OpenTasks() {
  const { rows, error } = useQuery(sql`SELECT file, title FROM tasks WHERE status = 'open' ORDER BY title`);
  if (error) return <p>{error}</p>;
  return <ul>{rows.map(t => <li key={t.file}>{t.title}</li>)}</ul>;
});
```

Open the file in VS Code or Chrome with [the Open View extension](https://github.com/gilnimer/openview#install-it). The extension has these packages inside: you install them only so that your editor knows the types.

| function | what it does |
|---|---|
| `defineView` | makes a view, and names its title, readers, writers and what it must be given |
| `sql`, `useQuery` | ask a question of the readers. It is asked again when a file changes |
| `useFile` | a picture, a video or a sound as an address |
| `useWriter` | changes files, and makes new ones, through a writer |
| `open` | opens another view |
| `useTitle`, `host`, `today` | the name of the tab, the software that shows the view, and the date |

A view imports its own files, React and the packages of Open View, and no other package. An agent that writes a view reads [AGENTS.md](AGENTS.md), which comes with this package.
