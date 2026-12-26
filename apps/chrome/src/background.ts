// The toolbar button and the first run both go to the options page, which says if Chrome lets the extension read files.
chrome.runtime.onInstalled.addListener(d => { if (d.reason === 'install') chrome.runtime.openOptionsPage(); });
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
