# <img src="logo/openview.svg" width="40" align="top" alt=""> Open View

**Opens as it is. Shows what is.**

An open view is a file that draws other files, in the form that fits your question.

1. **A view opens as it is.** It names its parts and its files, and needs nothing from the place where it opens.
2. **What it names is all it can reach.** This is true for what it reads and what it changes.
3. **Files are the truth.** A view reads them as they are now and keeps no copy. Data from elsewhere first becomes a file, with its origin and date.
4. **A view is honest.** Each fact leads back to its file. The view says what is missing, and it separates fact from judgement.
5. **Views compose.** A view does not know what is around it, so any view can be a part of another.
6. **A view is a file too.** A person can ask for it, an agent can write it, and its owner can change it.

[The pieces](PIECES.md) says what an open view is made of.

![The board of the example, in VS Code](media/vscode.png)

## Try it

The first engine is here, and it is young. You need Node 24 and Chrome.

```sh
npm install
npm run example    # prints an address: open it in a browser
npm test
```

## Open the same file in VS Code and in Chrome

```sh
npm run package                                                # builds both extensions
code --install-extension apps/vscode/dist/openview.vsix
```

- **VS Code:** open this folder and click [`examples/records/views/board.view.tsx`](examples/records/views/board.view.tsx). For your own folders, right-click a `.view.tsx` file, then *Open With… → Open View*. The *Open View* icon at the side lists every view in the open folder, and below each one the views it is made of. ⌘⇧V (Ctrl+Shift+V) switches between a view and its code.
- **Chrome:** go to `chrome://extensions`, turn on *Developer mode*, and load `apps/chrome/dist` with *Load unpacked*. In the details of the extension, turn on *Allow access to file URLs*. Then drag the same file into Chrome. It asks which folder the view may read.

`npm run test:apps` does this in both programs. It needs VS Code, and Chromium from Playwright.

## Go from view to view

`open(Task, { file: task.file })` opens another view and gives it what it needs. In a browser this is in the address, so Back, Forward, Reload and a copied address work:

```
file:///…/views/task.view.tsx#file=/…/data/tasks/order-desks.task.md
```

A view can also open itself with other values. A view with pages does this: `open(Main, { page: 'backlog' })` gives `main.view.tsx#page=backlog`.

## Name the tab

The tab of a view shows its `title`. A view can give a better one while it shows something: `useTitle(task.title)`. Only the view that was opened names its tab, not the views inside it.

## Leave out what the software already shows

`host()` gives the name of the software that shows the view: `vscode`, `chrome` or `page`. VS Code has a list of all views, so a view can leave out its own menu there:

```tsx
{host() !== 'vscode' && <Menu />}
```

CSS can do the same with `[data-host=vscode]`. Use it for menus, not for facts: a view says the same everywhere.

## Change records

A view that names a writer can change files. [The table of the example](examples/records/views/tasks.view.tsx) changes who does a task and how far it is:

```tsx
readers: { tasks: markdown('../data/tasks', { ending: '.task.md' }) },
writers: { tasks: dreamteamer('../data/tasks') },
```
```tsx
const change = useWriter('tasks');
change.mutate(task.file, { status: { from: 'to-do', to: 'doing' } });
```

Before the first change, Open View asks if this view may change `tasks`. The writer then starts a small command. It makes the change with the project's own dreamteamer, and ends. Nothing stays running. It changes fields of records that exist; it makes no new record and removes none.

- **VS Code:** nothing to set up. A view can read all the folders that are open in the window. It can change only the open folder that holds it.
- **Chrome:** Chrome starts a command only after a setup. Do this one time, and name the folders that may change:

  ```sh
  node packages/dreamteamer/dist/openview-dreamteamer.mjs setup chrome examples/records
  ```

  It prints the two files that it wrote. Run it again to name other folders, or when you move this folder or change your Node. `remove chrome` takes it back.

The command runs the dreamteamer that is installed in the project, so name only projects that you trust. It does not work on Windows yet.

[The example](examples/records) is an office move: its tasks, [a board](examples/records/views/board.view.tsx) that draws them, and [a table](examples/records/views/tasks.view.tsx) that can also change them. Open both, and a change in the table moves the card on the board.

| folder | what it is |
|---|---|
| [`packages/engine`](packages/engine) | Shows a view. Any software can put it inside. |
| [`packages/react`](packages/react) | What you import to write a view. |
| [`packages/markdown`](packages/markdown) | Reader for folders of Markdown files. |
| [`packages/files`](packages/files) | Reader for the names of files, such as pictures. `useFile(file)` gets the content of one. |
| [`packages/dreamteamer`](packages/dreamteamer) | Writer for the records of a [dreamteamer](https://www.npmjs.com/package/dreamteamer) project. |
| [`packages/pane`](packages/pane) | Puts the engine in a closed page, for software that has the files outside it. |
| [`apps/page`](apps/page) | A plain web page with [the engine inside](apps/page/src/page.ts). |
| [`apps/vscode`](apps/vscode) | The VS Code extension. |
| [`apps/chrome`](apps/chrome) | The Chrome extension. |

## Versions

One version for all the packages and both extensions, and a git tag for each: `v0.1.0`. [CHANGELOG.md](CHANGELOG.md) says what changed. [`release.mjs`](release.mjs) makes a version and publishes it.

[Privacy](PRIVACY.md): the extensions collect nothing and send nothing.
