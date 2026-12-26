# Open View

**Opens as it is. Shows what is.**

An open view is a file that draws other files, in the form that fits your question.

1. **A view opens as it is.** It names its parts and its files, and needs nothing from the place where it opens.
2. **What it names is all it can reach.** This is true for what it reads and what it changes.
3. **Files are the truth.** A view reads them as they are now and keeps no copy. Data from elsewhere first becomes a file, with its origin and date.
4. **A view is honest.** Each fact leads back to its file. The view says what is missing, and it separates fact from judgement.
5. **Views compose.** A view does not know what is around it, so any view can be a part of another.
6. **A view is a file too.** A person can ask for it, an agent can write it, and its owner can change it.

[The pieces](PIECES.md) says what an open view is made of.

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

- **VS Code:** open this folder and click [`examples/tasks/views/board.view.tsx`](examples/tasks/views/board.view.tsx). For your own folders, right-click a `.view.tsx` file, then *Open With… → Open View*.
- **Chrome:** go to `chrome://extensions`, turn on *Developer mode*, and load `apps/chrome/dist` with *Load unpacked*. In the details of the extension, turn on *Allow access to file URLs*. Then drag the same file into Chrome. It asks which folder the view may read.

`npm run test:apps` does this in both programs. It needs VS Code, and Chromium from Playwright.

[The example](examples/tasks) is a folder of tasks, and [a view](examples/tasks/views/board.view.tsx) that draws them.

| folder | what it is |
|---|---|
| [`packages/engine`](packages/engine) | Shows a view. Any software can put it inside. |
| [`packages/react`](packages/react) | What you import to write a view. |
| [`packages/markdown`](packages/markdown) | Reader for folders of Markdown files. |
| [`packages/pane`](packages/pane) | Puts the engine in a closed page, for software that has the files outside it. |
| [`apps/page`](apps/page) | A plain web page with [the engine inside](apps/page/src/page.ts). |
| [`apps/vscode`](apps/vscode) | The VS Code extension. |
| [`apps/chrome`](apps/chrome) | The Chrome extension. It only reads. |
