# The page in the Chrome Web Store

What to fill in at <https://chrome.google.com/webstore/devconsole>. The picture is [`media/chrome.png`](../../media/chrome.png), the icon is [`logo/icon-128.png`](../../logo/icon-128.png).

**Category:** Developer Tools. **Language:** English.

## Description

An open view is a file that draws other files. Open a `.view.tsx` file from your computer in Chrome, and see its drawing in place of its code: a board, a table or a page, made from the Markdown files, pictures and videos next to it.

- It draws your files as they are now. Change a file, and the drawing changes.
- You choose which folder a view may read.
- A view runs in a closed page, with no way to the web.
- A view can change records only after you allow it, and after a setup on your computer.

The extension collects nothing and sends nothing. The same files open in VS Code. The code is open: https://github.com/gilnimer/openview

After you install it, open its details in chrome://extensions and turn on "Allow access to file URLs".

## Privacy

- **Single purpose:** shows a view file (`.view.tsx`) on this computer as its drawing.
- **storage:** keeps which folders the person allowed, and which views may change files.
- **nativeMessaging:** when the person changes a record in a view, this starts the local command `openview-dreamteamer`, which writes the change to the file. It works only after the person installs that command and allows the view.
- **Host permission `file:///*`:** the extension works only on files of this computer. It reads the view file that the person opens, and the files that this view names, in the folder that the person allowed.
- **Remote code:** no. All the code of the extension is in the package. A view is a file that the person opens from their own computer. It runs in a sandboxed page with no access to the web or to the extension.
- **Data usage:** none of the kinds of data is collected.
- **Privacy policy:** https://github.com/gilnimer/openview/blob/main/PRIVACY.md
