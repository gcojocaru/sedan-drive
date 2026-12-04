(() => {
  const STORAGE_KEY = "game-indexeddb-editor:speed-multiplier";
  const status = {
    enabled: localStorage.getItem(STORAGE_KEY) === "2",
    applied: false,
    multiplier: 1,
    error: null,
  };

  Object.defineProperty(globalThis, "__sedanSpeedBoostStatus", {
    configurable: true,
    value: status,
  });

  if (!status.enabled) {
    status.applied = true;
    return;
  }

  const patched = new WeakSet();
  const patchCatalog = (cars) => {
    for (const car of cars) {
      if (!car?.props || patched.has(car.props)) continue;
      if (Number.isFinite(car.props.top)) car.props.top *= 2;
      if (Number.isFinite(car.props.power)) car.props.power *= 2;
      patched.add(car.props);
    }
    status.applied = true;
    status.multiplier = 2;
  };

  // The module import normally completes before drive-map.js starts. This short-lived
  // guard also catches the catalog's first lookup if both module graphs finish together.
  const nativeFind = Array.prototype.find;
  const guardedFind = function (...args) {
    if (
      this.length >= 2 &&
      this.every?.((item) => item?.props && typeof item.id === "string" && Number.isFinite(item.props.top))
    ) {
      patchCatalog(this);
    }
    return nativeFind.apply(this, args);
  };
  Array.prototype.find = guardedFind;

  const catalogUrl = new URL("/sedan-drive/car-catalog.js", location.origin).href;
  void import(catalogUrl)
    .then(({ CARS }) => {
      patchCatalog(CARS);
    })
    .catch((error) => {
      status.error = error instanceof Error ? error.message : String(error);
    })
    .finally(() => {
      if (Array.prototype.find === guardedFind) Array.prototype.find = nativeFind;
    });
})();
