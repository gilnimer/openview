# Open View, for agents

An open view is a `.view.tsx` file that draws other files. What do you want to do?

- **Install Open View for a person:** follow [SETUP.md](SETUP.md).
- **Write or change a view:** read [packages/react/AGENTS.md](packages/react/AGENTS.md). In a project with `@openview/react`, it is at `node_modules/@openview/react/AGENTS.md`.
- **Change this repository:** read on.

## This repository

[README.md](README.md) has the ideas and a table of the folders, [PIECES.md](PIECES.md) the words that the code uses. You need Node 24.

| command | what it does |
|---|---|
| `npm run build` | builds everything; the tests need it |
| `npm run types` | checks the types |
| `npm test` | the engine, the readers and the writer; needs Chrome |
| `npm run test:apps` | both extensions; opens a VS Code window for some seconds; needs VS Code, and Chromium from Playwright |
| `npm run test:npm` | the packages as npm gives them |
| `npm run package` | makes `apps/vscode/dist/openview.vsix` and `apps/chrome/dist` |

## Rules

- Explicit, no magic. Code names what it uses. When something is missing, it fails with one sentence that a person understands. It does not guess, and it does not quietly use something else.
- A view reaches only what it names. Do not weaken the closed frame, the check of the questions, or the limits on folders. A change there needs a test.
- A view never writes a file. A writer does, after a person allows it, and it refuses when the file has another value than the view showed.
- Text for people is short, in simple English. Every package, app and example has a `README.md`: change it together with the code.
- This repository is public: no names of clients, no paths of your computer, no private mail addresses.
- The example is also what the tests read. `examples/records/parts/ui/styles.css` is made by `npm run build`: change `theme.css`, not that file.
- Commit, push and publish only when a person asks for it. [`release.mjs`](release.mjs) says how a version is made.
