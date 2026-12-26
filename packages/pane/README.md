# @openview/pane

Puts the engine of [Open View](https://github.com/gilnimer/openview) in a closed page of its own, for software that has the files outside that page. The extensions for VS Code and Chrome use it.

`@openview/pane/inside` runs in the closed page, and `@openview/pane/outside` gives it the files, by messages. [The VS Code extension](https://github.com/gilnimer/openview/tree/main/apps/vscode/src) is an example.
