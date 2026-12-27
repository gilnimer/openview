// The toolbar button and the first run both go to the options page, which says if Chrome lets the extension read files.
chrome.runtime.onInstalled.addListener(d => {
  if (d.reason === 'install') chrome.runtime.openOptionsPage();
  // here and not in the manifest, because a site in the manifest is one that a person must allow to install the extension.
  // Chrome runs it only after they turn Bitbucket on
  chrome.scripting.registerContentScripts([{ id: 'bitbucket', js: ['content.js'], runAt: 'document_end', matches: ['https://bitbucket.org/*/raw/*.view.tsx', 'https://bitbucket.org/*/raw/*.view.tsx?at=*'] }]);
});
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
