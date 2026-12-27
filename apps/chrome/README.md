# Open View for Chrome

A `.view.tsx` file on this computer opens in Chrome as its drawing.

![A board of tasks, drawn from Markdown files](../../media/chrome.png)

To install it, see [the main README](../../README.md#install-it). To build it from here: `npm run package` in the main folder, then load `apps/chrome/dist` with *Load unpacked*.

| file | what it does |
|---|---|
| [`src/content.ts`](src/content.ts) | Runs on a view file, and puts the page of the extension over its code. |
| [`src/view.ts`](src/view.ts) | That page. It asks which folder the view may read, and reads the files. |
| [`src/inside.ts`](src/inside.ts) | The closed page with the engine. It reaches neither the web nor the extension. |
| [`src/options.ts`](src/options.ts) | Says if the extension is ready, and lists what you allowed. |

A change of a record goes to the command of [`@openview/dreamteamer`](../../packages/dreamteamer), after its setup.

The `key` in [`src/manifest.json`](src/manifest.json) gives the extension the same id on every computer. The command starts only for that id. [STORE.md](STORE.md) is the text for the Chrome Web Store.
