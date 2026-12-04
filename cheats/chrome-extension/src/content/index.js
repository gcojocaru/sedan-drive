// Chrome loads content scripts as classic scripts, so this file bootstraps a module.
void import(chrome.runtime.getURL("src/content/main.js"));
