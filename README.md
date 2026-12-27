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

## Install it

### With an agent

Give this to Claude Code, or to another agent, in the folder of a project that has views:

```
Download https://raw.githubusercontent.com/gilnimer/openview/main/SETUP.md with curl, and follow it for this folder.
```

It asks where you want to open the views, in VS Code, in Chrome or in both. It installs what you choose, tells you which clicks are yours, and opens a view.

To send a project with views to someone, send them this, with your repository and branch:

```
Clone <repository>, branch <branch>. Then download https://raw.githubusercontent.com/gilnimer/openview/main/SETUP.md with curl, and follow it for that folder.
```

### By hand

Both files are in the [newest release](https://github.com/gilnimer/openview/releases/latest).

- **VS Code:** `code --install-extension openview.vsix`. Then right-click a `.view.tsx` file, and *Open With… → Open View*. The *Open View* icon at the side lists every view in the open folder, and below each one the views it is made of. ⌘⇧V (Ctrl+Shift+V) switches between a view and its code.
- **Chrome:** unzip `openview-chrome.zip` into a folder that stays. Go to `chrome://extensions`, turn on *Developer mode*, and load that folder with *Load unpacked*. In the details of the extension, turn on *Allow access to file URLs*. Then drag a `.view.tsx` file into Chrome. It asks which folder the view may read. A view in a public repository on GitHub opens from its raw address: [try it](https://raw.githubusercontent.com/gilnimer/openview/refs/heads/main/examples/records/views/board.view.tsx). [Bitbucket](apps/chrome/README.md#views-on-github-and-bitbucket) works too, also with private repositories, after you turn it on.

## Write a view

[`@openview/react`](packages/react) says how, with a first view to copy. An agent can write one too: [its instructions](packages/react/AGENTS.md) come with that package. Tell it which files to draw, and what you want to know.

## Try the example

[The example](examples/records) is an office move: its tasks, [a board](examples/records/views/board.view.tsx) that draws them, and [a table](examples/records/views/tasks.view.tsx) that can also change them. Open both, and a change in the table moves the card on the board. Its components are from [shadcn/ui](https://ui.shadcn.com).

You need Node 24 and Chrome.

```sh
npm install
npm run example    # prints an address: open it in a browser
npm test
```

`npm run package` builds both extensions from this folder: `apps/vscode/dist/openview.vsix` and `apps/chrome/dist`. `npm run test:apps` tests them in both programs. It needs VS Code, and Chromium from Playwright.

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

Before the first change, Open View asks if this view may change `tasks`. The writer then starts a small command. It makes the change with the project's own dreamteamer, and ends. Nothing stays running.

`change.create({ title: 'Buy a tree' })` makes a new record. Open View asks for that apart from changes. No view can remove a record.

- **VS Code:** nothing to set up. A view can read all the folders that are open in the window. It can change only the open folder that holds it.
- **Chrome:** Chrome starts a command only after a setup. Do this one time, and name the folders that may change:

  ```sh
  npm install --global @openview/dreamteamer
  openview-dreamteamer setup chrome /path/to/project
  ```

  It prints the two files that it wrote. Run it again to name other folders, or when you change your Node. `openview-dreamteamer remove chrome` takes it back.

The command runs the dreamteamer that is installed in the project, so name only projects that you trust. It does not work on Windows yet.

## What is here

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
| [`examples/records`](examples/records) | The example. |

An agent that works in this repository begins with [AGENTS.md](AGENTS.md).

## Versions

One version for all the packages and both extensions, and a git tag for each: `v0.1.0`. [CHANGELOG.md](CHANGELOG.md) says what changed. [`release.mjs`](release.mjs) makes a version and publishes it.

[Privacy](PRIVACY.md): the extensions collect nothing and send nothing.
