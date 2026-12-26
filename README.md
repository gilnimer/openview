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

[The example](examples/tasks) is a folder of tasks, and [a view](examples/tasks/views/board.view.tsx) that draws them.

| folder | what it is |
|---|---|
| [`packages/engine`](packages/engine) | Shows a view. Any software can put it inside. |
| [`packages/react`](packages/react) | What you import to write a view. |
| [`packages/markdown`](packages/markdown) | Reader for folders of Markdown files. |
| [`apps/page`](apps/page) | A plain web page with [the engine inside](apps/page/src/page.ts). |
