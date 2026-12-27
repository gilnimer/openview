# @openview/pane

Puts the engine of [Open View](https://github.com/gilnimer/openview) in a closed page of its own, for software that has the files outside that page. The extensions for VS Code and Chrome use it.

```sh
npm install @openview/pane @openview/engine @openview/react @openview/markdown
```

| import | where it runs | what it does |
|---|---|---|
| `runPane` from `@openview/pane/inside` | in the closed page | Starts the engine and draws the view. |
| `servePane` from `@openview/pane/outside` | in your software | Gives the page its files, and hears which view it wants to open. |

Both get a `port`: how to `send` a message to the other side, and how to `hear` one.

[The VS Code extension](https://github.com/gilnimer/openview/tree/main/apps/vscode/src) is an example.
