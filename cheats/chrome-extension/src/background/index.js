const MESSAGE_TYPE = "indexeddb-editor:command";
const PAGE_EDITOR_FILE = "src/page/indexeddb-editor.js";

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== MESSAGE_TYPE) {
    return false;
  }

  runOnActivePage(message.command)
    .then((data) => sendResponse({ ok: true, data }))
    .catch((error) => {
      sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    });

  return true;
});

async function runOnActivePage(command) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab?.id) {
    throw new Error("No active tab is available.");
  }

  if (!/^https?:/.test(tab.url ?? "")) {
    throw new Error("Open the game in a regular http or https tab first.");
  }

  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    world: "MAIN",
    files: [PAGE_EDITOR_FILE],
  });

  const [injectionResult] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    world: "MAIN",
    func: async (pageCommand) => {
      const editor = globalThis.__gameIndexedDbEditor;
      if (!editor) {
        throw new Error("The page IndexedDB editor did not initialize.");
      }
      return editor.execute(pageCommand);
    },
    args: [command],
  });

  if (injectionResult?.error) {
    throw new Error(injectionResult.error.message ?? "Page command failed.");
  }

  return injectionResult?.result;
}
