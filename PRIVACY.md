# Privacy

The Open View extensions for VS Code and Chrome collect nothing and send nothing. They have no server, no account and no statistics. Chrome asks GitHub or Bitbucket for files only when you open a view that is there.

- **What they read:** the view that you open, and the files that it names, in the folders that you allow. This stays on your computer.
- **Views on GitHub, in Chrome:** when you open the raw address of a view, the extension asks GitHub for the list of the files in that public repository, and for the files that the view names. GitHub sees these questions, as it sees each page that you open there. The extension does not sign in.
- **Views on Bitbucket, in Chrome:** only after you turn it on. When you open the raw address of a view, the extension asks bitbucket.org for the files of that repository, with the sign-in that your browser has. The extension does not read or keep the sign-in, and the view never gets it. Chrome keeps a copy of the repository on this computer, one commit of each, so that the next view opens fast. *Turn off* in the options deletes it. Chrome can also keep single files that it read, as it does for each page.
- **What they change:** only records that a view names, and only after you allow it.
- **What they keep:** in the settings of your own VS Code or Chrome, the folders that you allowed, and which views may change files. You can take each one back.
- **What a view can do:** it runs in a closed page with no way to the web.

Questions: [open an issue](https://github.com/gilnimer/openview/issues).
