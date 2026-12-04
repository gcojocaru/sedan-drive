(() => {
  const API_VERSION = 2;
  if (globalThis.__gameIndexedDbEditor?.version === API_VERSION) {
    return;
  }

  const requestResult = (request) =>
    new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed."));
    });

  const transactionDone = (transaction) =>
    new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB transaction failed."));
      transaction.onabort = () => reject(transaction.error ?? new Error("IndexedDB transaction was aborted."));
    });

  const openExistingDatabase = (name) =>
    new Promise((resolve, reject) => {
      const request = indexedDB.open(name);
      let missing = false;

      request.onupgradeneeded = () => {
        missing = request.oldVersion === 0;
        request.transaction?.abort();
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        reject(
          missing
            ? new Error(`Database "${name}" does not exist on this page.`)
            : request.error ?? new Error(`Could not open database "${name}".`),
        );
      };
    });

  const withDatabase = async (name, callback) => {
    const database = await openExistingDatabase(name);
    try {
      return await callback(database);
    } finally {
      database.close();
    }
  };

  const encodeKey = (key) => {
    if (key instanceof Date) {
      return { type: "date", value: key.toISOString() };
    }
    if (key instanceof ArrayBuffer) {
      return { type: "binary", value: Array.from(new Uint8Array(key)) };
    }
    if (ArrayBuffer.isView(key)) {
      return { type: "binary", value: Array.from(new Uint8Array(key.buffer, key.byteOffset, key.byteLength)) };
    }
    if (Array.isArray(key)) {
      return { type: "array", value: key.map(encodeKey) };
    }
    return { type: typeof key, value: key };
  };

  const decodeKey = (encoded) => {
    switch (encoded?.type) {
      case "date":
        return new Date(encoded.value);
      case "binary":
        return Uint8Array.from(encoded.value).buffer;
      case "array":
        return encoded.value.map(decodeKey);
      case "number":
      case "string":
        return encoded.value;
      default:
        throw new Error("Unsupported or missing IndexedDB key.");
    }
  };

  const toDisplayValue = (value, seen = new WeakSet()) => {
    if (value === undefined) return { $type: "undefined" };
    if (typeof value === "bigint") return { $type: "bigint", value: value.toString() };
    if (typeof value === "number" && !Number.isFinite(value)) {
      return { $type: "number", value: String(value) };
    }
    if (value instanceof Date) return { $type: "date", value: value.toISOString() };
    if (value instanceof ArrayBuffer) {
      return { $type: "binary", value: Array.from(new Uint8Array(value)) };
    }
    if (ArrayBuffer.isView(value)) {
      return {
        $type: value.constructor.name,
        value: Array.from(new Uint8Array(value.buffer, value.byteOffset, value.byteLength)),
      };
    }
    if (value instanceof Map) {
      if (seen.has(value)) return { $type: "circular" };
      seen.add(value);
      const result = {
        $type: "map",
        value: Array.from(value, ([key, item]) => [toDisplayValue(key, seen), toDisplayValue(item, seen)]),
      };
      seen.delete(value);
      return result;
    }
    if (value instanceof Set) {
      if (seen.has(value)) return { $type: "circular" };
      seen.add(value);
      const result = { $type: "set", value: Array.from(value, (item) => toDisplayValue(item, seen)) };
      seen.delete(value);
      return result;
    }
    if (value && typeof value === "object") {
      if (seen.has(value)) return { $type: "circular" };
      seen.add(value);
      const result = Array.isArray(value) ? [] : {};
      for (const [key, item] of Object.entries(value)) {
        result[key] = toDisplayValue(item, seen);
      }
      seen.delete(value);
      return result;
    }
    return value;
  };

  const getValueAtPath = (record, path) => {
    let current = record;
    for (const segment of path) {
      if (current === null || (typeof current !== "object" && typeof current !== "function")) {
        throw new Error(`Property path ${path.join(".")} does not exist.`);
      }
      current = current[segment];
    }
    return current;
  };

  const setValueAtPath = (record, path, value) => {
    if (!Array.isArray(path) || path.length === 0) {
      throw new Error("Choose a nested property to update.");
    }

    const parent = getValueAtPath(record, path.slice(0, -1));
    if (parent === null || typeof parent !== "object") {
      throw new Error(`Cannot update ${path.join(".")}.`);
    }
    parent[path.at(-1)] = value;
  };

  const putRecord = (store, record, key) =>
    store.keyPath === null ? store.put(record, key) : store.put(record);

  const updateRecord = async ({ databaseName, storeName, key, path, value, increment }) =>
    withDatabase(databaseName, async (database) => {
      if (!database.objectStoreNames.contains(storeName)) {
        throw new Error(`Object store "${storeName}" does not exist.`);
      }

      const transaction = database.transaction(storeName, "readwrite");
      const done = transactionDone(transaction);
      const store = transaction.objectStore(storeName);
      const decodedKey = decodeKey(key);

      try {
        const record = await requestResult(store.get(decodedKey));
        if (record === undefined) {
          throw new Error("The selected record no longer exists.");
        }

        let nextValue = value;
        if (increment !== undefined) {
          const currentValue = getValueAtPath(record, path);
          if (typeof currentValue !== "number" || !Number.isFinite(currentValue)) {
            throw new Error(`${path.join(".")} is not a finite number.`);
          }
          nextValue = currentValue + increment;
        }

        setValueAtPath(record, path, nextValue);
        await requestResult(putRecord(store, record, decodedKey));
        await done;
        return { value: toDisplayValue(nextValue), record: toDisplayValue(record) };
      } catch (error) {
        try {
          transaction.abort();
        } catch {
          // The transaction may already have completed or aborted.
        }
        await done.catch(() => {});
        throw error;
      }
    });

  const commands = {
    getSpeedBoost() {
      const available =
        location.hostname === "gcojocaru.github.io" && location.pathname.startsWith("/sedan-drive/");
      if (!available) return { available: false, enabled: false, applied: false, error: null };

      const enabled = localStorage.getItem("game-indexeddb-editor:speed-multiplier") === "2";
      const runtime = globalThis.__sedanSpeedBoostStatus;
      return {
        available: true,
        enabled,
        applied: enabled ? runtime?.applied === true && runtime?.multiplier === 2 : true,
        error: runtime?.error ?? null,
      };
    },

    setSpeedBoost({ enabled }) {
      if (
        location.hostname !== "gcojocaru.github.io" ||
        !location.pathname.startsWith("/sedan-drive/")
      ) {
        throw new Error("Open Sedan Drive before changing its speed.");
      }

      const storageKey = "game-indexeddb-editor:speed-multiplier";
      if (enabled) localStorage.setItem(storageKey, "2");
      else localStorage.removeItem(storageKey);

      setTimeout(() => location.reload(), 120);
      return { enabled: Boolean(enabled), reloading: true };
    },

    async listDatabases() {
      if (typeof indexedDB.databases !== "function") {
        throw new Error("This browser cannot enumerate IndexedDB databases.");
      }
      const databases = await indexedDB.databases();
      return databases
        .filter(({ name }) => Boolean(name))
        .map(({ name, version }) => ({ name, version }))
        .sort((left, right) => left.name.localeCompare(right.name));
    },

    async listStores({ databaseName }) {
      return withDatabase(databaseName, async (database) =>
        Array.from(database.objectStoreNames, (name) => {
          const transaction = database.transaction(name, "readonly");
          const store = transaction.objectStore(name);
          return {
            name,
            keyPath: store.keyPath,
            autoIncrement: store.autoIncrement,
          };
        }),
      );
    },

    async listRecords({ databaseName, storeName, limit = 250 }) {
      return withDatabase(databaseName, async (database) => {
        const transaction = database.transaction(storeName, "readonly");
        const store = transaction.objectStore(storeName);

        return new Promise((resolve, reject) => {
          const records = [];
          const request = store.openCursor();
          request.onerror = () => reject(request.error ?? new Error("Could not read records."));
          request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor || records.length >= limit) {
              resolve(records);
              return;
            }
            records.push({
              key: encodeKey(cursor.primaryKey),
              label: String(cursor.primaryKey),
              value: toDisplayValue(cursor.value),
            });
            cursor.continue();
          };
        });
      });
    },

    async getRecord({ databaseName, storeName, key }) {
      return withDatabase(databaseName, async (database) => {
        const transaction = database.transaction(storeName, "readonly");
        const record = await requestResult(transaction.objectStore(storeName).get(decodeKey(key)));
        if (record === undefined) {
          throw new Error("The selected record no longer exists.");
        }
        return toDisplayValue(record);
      });
    },

    async updateProperty(payload) {
      return updateRecord(payload);
    },

    async incrementProperty(payload) {
      return updateRecord(payload);
    },
  };

  Object.defineProperty(globalThis, "__gameIndexedDbEditor", {
    configurable: true,
    value: Object.freeze({
      version: API_VERSION,
      execute(command) {
        const handler = commands[command?.operation];
        if (!handler) {
          throw new Error(`Unknown IndexedDB operation: ${command?.operation ?? "missing"}.`);
        }
        return handler(command.payload ?? {});
      },
    }),
  });
})();
