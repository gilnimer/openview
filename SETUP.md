# Set up Open View for a person

These are instructions for an agent, such as Claude Code. A person asked you to follow them for one folder on their computer, "the project". Its views are files that end with `.view.tsx`. At the end, the person sees one of them drawn, in VS Code, in Chrome, or in both.

**How to work**

- Lead the person through it as a wizard: one question at a time, with choices. Use your tool for questions when you have one (in Claude Code: `AskUserQuestion`).
- Say in one line what a step does before you do it. Do only the steps for what the person chose.
- When a step fails, show the error and stop. Do not try another way that is not written here.
- Give full paths, not `~`, in what the person must copy.

This is tested on macOS only. On Linux or Windows, tell the person that before you begin, and ask if they want to go on. On Windows, views cannot change files.

## 1. Look, and change nothing

If the person named a repository and not a folder, first ask in which folder to put it, and clone it there with the branch that they named.

- The views of the project: its files that end with `.view.tsx`, without `node_modules`. If there are none, say so and stop.
- VS Code: is there a command `code`? On macOS it can also be at `/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code`; use that full path then.
- Chrome: on macOS, `/Applications/Google Chrome.app`. It must be version 123 or newer.
- What is there already: `code --list-extensions --show-versions` lists `gilnimer.openview-vscode`, and `~/.openview/chrome/manifest.json` has the version for Chrome.

## 2. Ask where the views must open

Ask: "Where do you want to open the views?" The person can choose both.

- **VS Code**: a click on a view file shows its drawing. You do all of the setup.
- **Chrome**: a view opens as a page. The person does four clicks, because Chrome lets no program add this extension.

Offer only what is on the computer, and name what is missing. If a version is already installed, say so, and ask if they want the newest one.

## 3. VS Code

```sh
mkdir -p ~/.openview
curl -fL -o ~/.openview/openview.vsix https://github.com/gilnimer/openview/releases/latest/download/openview.vsix
code --install-extension ~/.openview/openview.vsix --force
code --list-extensions --show-versions | grep gilnimer.openview-vscode
```

A click opens a view as its drawing only with this setting:

```json
"workbench.editorAssociations": { "*.view.tsx": "openview.view" }
```

If `.vscode/settings.json` of the project has it, go on. If not, ask where to put it: in this project (its file can be shared through git), in the person's own VS Code settings, or nowhere (then: right-click a view, *Open With… → Open View*). Add only this line, and keep everything else in the file, comments too.

## 4. Chrome

```sh
mkdir -p ~/.openview/chrome
curl -fL -o ~/.openview/openview-chrome.zip https://github.com/gilnimer/openview/releases/latest/download/openview-chrome.zip
unzip -oq ~/.openview/openview-chrome.zip -d ~/.openview/chrome
```

If the extension was in Chrome already, the person opens `chrome://extensions` and clicks the round arrow on *Open View*. Then go to step 5.

If not, give the person these steps, with the full path filled in, and wait until they say that it is done:

1. Open `chrome://extensions` in Chrome, and turn on *Developer mode* at the top right.
2. Click *Load unpacked*, and choose the folder `<home>/.openview/chrome`. On macOS, press ⌘⇧G in that window and paste the path, because the folder is hidden.
3. On the card of *Open View*, click *Details*.
4. Turn on *Allow access to file URLs*.

To check, the person clicks the icon of Open View in Chrome (it can be behind the puzzle icon). The page that opens must begin with "Ready". If it does not, it says what is missing.

If *Developer mode* cannot be turned on, the company that manages the computer does not allow it. Say so, and offer VS Code.

The folder `~/.openview/chrome` must stay: Chrome loads the extension from it each time.

## 5. Changes from Chrome

Do this only when the person chose Chrome and a view of the project has `writers:` with `dreamteamer(…)`. In VS Code this needs no setup.

Ask: "Some views can change the files of this project. Do you want that from Chrome too?" Say that it runs the dreamteamer that is installed in the project, so they must trust the project. If yes (it needs Node 24):

```sh
npm install --global @openview/dreamteamer
openview-dreamteamer setup chrome <the full path of the project>
```

The setup replaces the list of folders from an earlier setup. Before you run it, look in `~/.openview/dreamteamer-chrome.sh`. If it names other folders, add them to the command. The project must also have its own packages: if it has no `node_modules`, ask before you run `npm ci` in it.

## 6. Show a view

If the project has `views/main.view.tsx`, use that one. If not, list the views by their `title`, and ask which one to open. A view with `needs` cannot open by itself: leave it out.

- **VS Code:** `code <project> <view file>`. If VS Code asks whether the person trusts the folder, they decide. Views open only in a trusted folder, because a view is code.
- **Chrome:** `open -a "Google Chrome" "file://<view file>"` on macOS, with spaces in the path written as `%20`. The first time, the page asks which folder the view may read. The person chooses the project, not only the folder of the view.

Ask the person if they see the drawing. If not, ask what the page says, and help with that.

## 7. End

Say in a few lines what you installed and where, which settings you changed, and how to take it back:

- VS Code: `code --uninstall-extension gilnimer.openview-vscode`
- Chrome: *Remove* in `chrome://extensions`, then delete `~/.openview/chrome`
- Changes from Chrome: `openview-dreamteamer remove chrome`

To get a newer version later, the person asks you for the same setup again.
