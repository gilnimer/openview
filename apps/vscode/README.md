# Open View

**An open view is a file that draws other files.** Click a `.view.tsx` file, and see its drawing in place of its code.

![A board of tasks, drawn from Markdown files](https://raw.githubusercontent.com/gilnimer/openview/main/media/vscode.png)

- **It draws your files as they are now.** Change a file, and the drawing changes.
- **It reaches only what it names.** A view runs in a closed page, with no way to the web. It can read the folders that are open in the window.
- **It asks before it changes anything.** A view can change records only after you allow it.

## Write a view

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

You need to install nothing for this to open. For types in the editor: `npm install --save-dev @openview/react @openview/markdown`.

## Open it

Right-click the file, then *Open With… → Open View*. To open every view this way, add this to your settings:

```json
"workbench.editorAssociations": { "*.view.tsx": "openview.view" }
```

⌘⇧V (Ctrl+Shift+V) switches between a view and its code. The *Open View* icon at the side lists every view, and below each one the views it is made of.

[More about Open View](https://github.com/gilnimer/openview), and the same files in Chrome.
