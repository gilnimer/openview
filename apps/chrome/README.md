# Open View for Chrome

A `.view.tsx` file on this computer, on GitHub or on Bitbucket opens in Chrome as its drawing.

![A board of tasks, drawn from Markdown files](../../media/chrome.png)

To install it, see [the main README](../../README.md#install-it). To build it from here: `npm run package` in the main folder, then load `apps/chrome/dist` with *Load unpacked*.

| file | what it does |
|---|---|
| [`src/content.ts`](src/content.ts) | Runs on a view file, and puts the page of the extension over its code. |
| [`src/view.ts`](src/view.ts) | That page. It gives the view its files, and asks first which folder of this computer it may read. |
| [`src/files.ts`](src/files.ts) | The files of a folder on this computer. |
| [`src/github.ts`](src/github.ts) | The files of a public repository on GitHub. |
| [`src/bitbucket.ts`](src/bitbucket.ts) | The files of a repository on Bitbucket, with the sign-in of the browser. |
| [`src/unpack.ts`](src/unpack.ts) | The files in a `.tar.gz`, which is how Bitbucket gives a whole repository. |
| [`src/rules.json`](src/rules.json) | GitHub lets no page run over a raw file. This changes that, for view files only. |
| [`src/inside.ts`](src/inside.ts) | The closed page with the engine. It reaches neither the web nor the extension. |
| [`src/options.ts`](src/options.ts) | Says if the extension is ready, and lists what you allowed. |

## Views on GitHub and Bitbucket

Open the raw address of a view. On GitHub the *Raw* button goes there, on Bitbucket *Open raw*. [The board of the example](https://raw.githubusercontent.com/gilnimer/openview/refs/heads/main/examples/records/views/board.view.tsx) is one.

- The view reads the files of its own repository, all from one commit, and nothing else. It cannot change them.
- It does not draw again when the repository changes: reload the page.

| | GitHub | Bitbucket |
|---|---|---|
| before the first view | nothing | click *Turn on* in the options of the extension, and allow the site |
| private repositories | stay code | open, when you are signed in to bitbucket.org in the same browser |
| limits | 60 questions in an hour. A view takes one or two when it opens, and pages that open soon after each other share them | none for a repository up to 20 MB, packed. A larger one is slow the first time, and a folder in it can have 5000 files |

Bitbucket needs half a second or more for each question. So a repository up to 20 MB comes as one download, and Chrome keeps it until there is a newer commit. From a larger one, a view gets its files one by one.

For Bitbucket, the extension uses the addresses that the website itself uses, because only those know your sign-in. Bitbucket does not document them, and can change them.

## Changes

A change of a record goes to the command of [`@openview/dreamteamer`](../../packages/dreamteamer), after its setup.

The `key` in [`src/manifest.json`](src/manifest.json) gives the extension the same id on every computer. The command starts only for that id. [STORE.md](STORE.md) is the text for the Chrome Web Store.
