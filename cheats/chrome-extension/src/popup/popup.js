const GAME_DEFAULTS = {
  databaseName: "sedan-player-progress",
  storeName: "progress",
  recordKey: { type: "string", value: "player" },
};

const elements = {
  status: document.querySelector("#status"),
  refresh: document.querySelector("#refresh"),
  addCash: document.querySelector("#add-cash"),
  walletCash: document.querySelector("#wallet-cash"),
  walletEarned: document.querySelector("#wallet-earned"),
  saveCash: document.querySelector("#save-cash"),
  saveEarned: document.querySelector("#save-earned"),
  speedState: document.querySelector("#speed-state"),
  toggleSpeed: document.querySelector("#toggle-speed"),
  database: document.querySelector("#database"),
  store: document.querySelector("#store"),
  record: document.querySelector("#record"),
  propertyTree: document.querySelector("#property-tree"),
  propertyForm: document.querySelector("#property-form"),
  propertyLabel: document.querySelector("#property-label"),
  propertyValue: document.querySelector("#property-value"),
};

const state = {
  records: [],
  recordValue: null,
  selectedPath: null,
  speedBoostAvailable: false,
  speedBoostEnabled: false,
};

function setStatus(message, tone = "neutral") {
  elements.status.textContent = message;
  elements.status.dataset.tone = tone;
}

function setBusy(isBusy) {
  for (const button of document.querySelectorAll("button")) {
    button.disabled = isBusy || button.dataset.unavailable === "true";
  }
  document.body.dataset.busy = String(isBusy);
}

async function pageCommand(operation, payload = {}) {
  const response = await chrome.runtime.sendMessage({
    type: "indexeddb-editor:command",
    command: { operation, payload },
  });

  if (!response?.ok) {
    throw new Error(response?.error ?? "The page command failed.");
  }
  return response.data;
}

function option(value, label) {
  const item = document.createElement("option");
  item.value = value;
  item.textContent = label;
  return item;
}

function encodedKeyId(key) {
  return JSON.stringify(key);
}

function currentRecord() {
  return state.records.find(({ key }) => encodedKeyId(key) === elements.record.value);
}

function valueAtPath(value, path) {
  return path.reduce((current, segment) => current?.[segment], value);
}

function isTaggedValue(value) {
  return value && typeof value === "object" && typeof value.$type === "string";
}

function isContainer(value) {
  return value !== null && typeof value === "object" && !isTaggedValue(value);
}

function formatEditorValue(value) {
  if (typeof value === "string") return value;
  if (value === undefined) return "undefined";
  return JSON.stringify(value, null, 2);
}

function parseEditorValue(text, originalValue) {
  const trimmed = text.trim();
  if (trimmed === "undefined") return undefined;

  try {
    return JSON.parse(trimmed);
  } catch {
    if (typeof originalValue === "string") return text;
    throw new Error("Enter valid JSON for this value.");
  }
}

function displayScalar(value) {
  if (isTaggedValue(value)) {
    return value.value === undefined ? `<${value.$type}>` : `<${value.$type}: ${String(value.value)}>`;
  }
  if (typeof value === "string") return JSON.stringify(value);
  return String(value);
}

function selectProperty(path, value) {
  if (isTaggedValue(value)) {
    setStatus("This special IndexedDB value is view-only.", "neutral");
    return;
  }
  state.selectedPath = path;
  elements.propertyLabel.textContent = path.join(".");
  elements.propertyValue.value = formatEditorValue(value);
  elements.propertyForm.hidden = false;
  elements.propertyValue.focus();
}

function renderPropertyTree() {
  elements.propertyTree.replaceChildren();
  elements.propertyForm.hidden = true;
  state.selectedPath = null;

  if (!isContainer(state.recordValue)) {
    elements.propertyTree.textContent = "This record has no nested properties.";
    return;
  }

  const root = document.createElement("ul");
  const appendEntries = (parent, value, path = []) => {
    for (const [key, childValue] of Object.entries(value)) {
      const childPath = [...path, key];
      const item = document.createElement("li");

      if (isContainer(childValue)) {
        const details = document.createElement("details");
        details.open = path.length < 1;
        const summary = document.createElement("summary");
        summary.textContent = `${key} ${Array.isArray(childValue) ? `[${childValue.length}]` : "{}"}`;
        const children = document.createElement("ul");
        appendEntries(children, childValue, childPath);
        details.append(summary, children);
        item.append(details);
      } else {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "property-row";
        const name = document.createElement("span");
        name.textContent = key;
        const valueLabel = document.createElement("code");
        valueLabel.textContent = displayScalar(childValue);
        button.append(name, valueLabel);
        button.addEventListener("click", () => selectProperty(childPath, childValue));
        item.append(button);
      }
      parent.append(item);
    }
  };

  appendEntries(root, state.recordValue);
  elements.propertyTree.append(root);
}

function updateWallet(record) {
  const cash = record?.wallet?.cash;
  const earned = record?.wallet?.earned;
  elements.walletCash.value = typeof cash === "number" ? String(cash) : "";
  elements.walletEarned.value = typeof earned === "number" ? String(earned) : "";
}

async function loadRecord() {
  const record = currentRecord();
  if (!record) {
    state.recordValue = null;
    elements.propertyTree.textContent = "No records found.";
    return;
  }

  state.recordValue = await pageCommand("getRecord", {
    databaseName: elements.database.value,
    storeName: elements.store.value,
    key: record.key,
  });
  renderPropertyTree();

  const isGameRecord =
    elements.database.value === GAME_DEFAULTS.databaseName &&
    elements.store.value === GAME_DEFAULTS.storeName &&
    encodedKeyId(record.key) === encodedKeyId(GAME_DEFAULTS.recordKey);
  if (isGameRecord) updateWallet(state.recordValue);
}

async function loadRecords(preferredKey = GAME_DEFAULTS.recordKey) {
  state.records = await pageCommand("listRecords", {
    databaseName: elements.database.value,
    storeName: elements.store.value,
  });
  elements.record.replaceChildren(
    ...state.records.map(({ key, label }) => option(encodedKeyId(key), label)),
  );

  const preferredId = encodedKeyId(preferredKey);
  if (state.records.some(({ key }) => encodedKeyId(key) === preferredId)) {
    elements.record.value = preferredId;
  }
  await loadRecord();
}

async function loadStores(preferredStore = GAME_DEFAULTS.storeName) {
  const stores = await pageCommand("listStores", { databaseName: elements.database.value });
  elements.store.replaceChildren(...stores.map(({ name }) => option(name, name)));
  if (stores.some(({ name }) => name === preferredStore)) {
    elements.store.value = preferredStore;
  }
  await loadRecords();
}

async function loadDatabases() {
  const databases = await pageCommand("listDatabases");
  elements.database.replaceChildren(
    ...databases.map(({ name, version }) => option(name, `${name} (v${version})`)),
  );

  if (databases.some(({ name }) => name === GAME_DEFAULTS.databaseName)) {
    elements.database.value = GAME_DEFAULTS.databaseName;
  }

  if (!elements.database.value) {
    throw new Error("No IndexedDB databases were found on this page.");
  }
  await loadStores();
}

async function loadSpeedBoost() {
  const speedBoost = await pageCommand("getSpeedBoost");
  state.speedBoostAvailable = speedBoost.available;
  state.speedBoostEnabled = speedBoost.enabled;
  elements.toggleSpeed.dataset.unavailable = String(!speedBoost.available);
  elements.toggleSpeed.disabled = !speedBoost.available;
  elements.toggleSpeed.textContent = speedBoost.enabled ? "Disable 2×" : "Enable 2×";
  elements.speedState.textContent = !speedBoost.available
    ? "Available on gcojocaru.github.io/sedan-drive"
    : speedBoost.error
    ? `Could not apply: ${speedBoost.error}`
    : speedBoost.enabled && speedBoost.applied
      ? "Active — top speed and engine power are doubled"
      : speedBoost.enabled
        ? "Enabled; reload the game to apply"
        : "Off — using the game’s original tuning";
}

async function runTask(task, successMessage) {
  setBusy(true);
  try {
    await task();
    setStatus(successMessage, "success");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : String(error), "error");
  } finally {
    setBusy(false);
  }
}

async function savePath(path, value) {
  const record = currentRecord();
  if (!record) throw new Error("Select a record first.");

  await pageCommand("updateProperty", {
    databaseName: elements.database.value,
    storeName: elements.store.value,
    key: record.key,
    path,
    value,
  });
  await loadRecord();
}

async function saveWalletField(field, input) {
  const value = Number(input.value);
  if (!Number.isFinite(value)) {
    throw new Error(`${field} must be a valid number.`);
  }
  await pageCommand("updateProperty", {
    databaseName: GAME_DEFAULTS.databaseName,
    storeName: GAME_DEFAULTS.storeName,
    key: GAME_DEFAULTS.recordKey,
    path: ["wallet", field],
    value,
  });
  await loadDatabases();
}

elements.refresh.addEventListener("click", () => runTask(loadDatabases, "Data refreshed."));
elements.database.addEventListener("change", () => runTask(() => loadStores(""), "Database loaded."));
elements.store.addEventListener("change", () => runTask(() => loadRecords({ type: "missing" }), "Object store loaded."));
elements.record.addEventListener("change", () => runTask(loadRecord, "Record loaded."));

elements.saveCash.addEventListener("click", () =>
  runTask(() => saveWalletField("cash", elements.walletCash), "Cash saved."),
);
elements.saveEarned.addEventListener("click", () =>
  runTask(() => saveWalletField("earned", elements.walletEarned), "Earned value saved."),
);
elements.addCash.addEventListener("click", () =>
  runTask(async () => {
    await pageCommand("incrementProperty", {
      databaseName: GAME_DEFAULTS.databaseName,
      storeName: GAME_DEFAULTS.storeName,
      key: GAME_DEFAULTS.recordKey,
      path: ["wallet", "cash"],
      increment: 50000,
    });
    await loadDatabases();
  }, "Added 50,000 cash."),
);
elements.toggleSpeed.addEventListener("click", () =>
  runTask(async () => {
    if (!state.speedBoostAvailable) throw new Error("Open Sedan Drive first.");
    const enabled = !state.speedBoostEnabled;
    await pageCommand("setSpeedBoost", { enabled });
    state.speedBoostEnabled = enabled;
    elements.toggleSpeed.textContent = enabled ? "Disable 2×" : "Enable 2×";
    elements.speedState.textContent = "Reloading the game to apply…";
  }, state.speedBoostEnabled ? "Restoring normal speed…" : "Enabling 2× speed…"),
);

elements.propertyForm.addEventListener("submit", (event) => {
  event.preventDefault();
  void runTask(async () => {
    const originalValue = valueAtPath(state.recordValue, state.selectedPath);
    const nextValue = parseEditorValue(elements.propertyValue.value, originalValue);
    await savePath(state.selectedPath, nextValue);
  }, "Property saved.");
});

void runTask(async () => {
  await loadSpeedBoost();
  await loadDatabases();
}, "Connected to the active page.");
