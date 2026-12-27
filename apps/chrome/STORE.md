# The page in the Chrome Web Store

What to fill in at <https://chrome.google.com/webstore/devconsole>. The picture is [`media/chrome.png`](../../media/chrome.png), the icon is [`logo/icon-128.png`](../../logo/icon-128.png).

**Category:** Developer Tools. **Language:** English.

## Description

An open view is a file that draws other files. Open a `.view.tsx` file from your computer in Chrome, and see its drawing in place of its code: a board, a table or a page, made from the Markdown files, pictures and videos next to it. The raw address of a view in a public repository on GitHub opens the same way, and one on Bitbucket after you turn it on.

- It draws your files as they are now. Change a file, and the drawing changes.
- You choose which folder of your computer a view may read. A view on GitHub or Bitbucket reads its own repository.
- A view runs in a closed page, with no way to the web.
- A view can change records only after you allow it, and after a setup on your computer.

The extension collects nothing. It asks GitHub or Bitbucket for files only when you open a view that is there. The same files open in VS Code. The code is open: https://github.com/gilnimer/openview

After you install it, open its details in chrome://extensions and turn on "Allow access to file URLs".

## Privacy

- **Single purpose:** shows a view file (`.view.tsx`), on this computer, in a public repository on GitHub or in a repository on Bitbucket, as its drawing.
- **storage:** keeps which folders the person allowed, and which views may change files.
- **nativeMessaging:** when the person changes a record in a view, this starts the local command `openview-dreamteamer`, which writes the change to the file. It works only after the person installs that command and allows the view.
- **Host permission `file:///*`:** for the files of this computer. The extension reads the view file that the person opens, and the files that this view names, in the folder that the person allowed.
- **Host permissions `https://raw.githubusercontent.com/*` and `https://api.github.com/*`:** for a view that the person opens from its raw address on GitHub. The first gives the files, the second the list of them. No other address is asked.
- **Optional host permission `https://bitbucket.org/*`:** for a view that the person opens from its raw address on Bitbucket. The extension asks for it only when the person clicks *Turn on* in its options. It reads the list of the files and the files of that repository, with the sign-in of the browser, so that private repositories work. It never changes anything there.
- **scripting:** registers the script of the extension for raw view files on bitbucket.org. It runs only after the person allows that site.
- **declarativeNetRequestWithHostAccess:** GitHub sends raw files with a `sandbox` policy, and then no page can run over them. One rule sends that policy without `sandbox`, only for addresses on raw.githubusercontent.com that end with `.view.tsx`. The file stays plain text, and its policy still lets no script run.
- **Remote code:** all the code of the extension is in the package. A view is a file that the person opens, from their own computer, from GitHub or from Bitbucket. It runs in a sandboxed page with no access to the web or to the extension.
- **Data usage:** none of the kinds of data is collected.
- **Privacy policy:** https://github.com/gilnimer/openview/blob/main/PRIVACY.md
