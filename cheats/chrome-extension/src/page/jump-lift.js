(() => {
  if (globalThis.__sedanJumpLiftStatus) return;

  const state = {
    ready: false,
    held: false,
    height: 0,
    velocity: 0,
    error: null,
  };
  Object.defineProperty(globalThis, "__sedanJumpLiftStatus", {
    configurable: true,
    value: state,
  });

  const moduleUrl = new URL(
    "/sedan-drive/vendor/three-0.184.0/build/three.module.js",
    location.origin,
  ).href;

  void import(moduleUrl)
    .then((THREE) => {
      const MAX_HEIGHT = 35;
      const JUMP_VELOCITY = 3.2;
      const CLIMB_SPEED = 2.4;
      const FALL_ACCELERATION = 5.2;
      const MAX_FALL_SPEED = 5;
      const wheelNames = ["wheel_front_R", "wheel_front_L", "wheel_rear_R", "wheel_rear_L"];
      let playerPosition = null;
      let playerCamera = null;
      let cameraPosition = null;
      let lastFrame = performance.now();

      const looksLikePlayerCar = (object) =>
        object?.parent?.isScene &&
        wheelNames.every((name) => Boolean(object.getObjectByName?.(name)));

      const capturePlayerCar = (object) => {
        if (playerPosition || !looksLikePlayerCar(object)) return;
        playerPosition = object.position;
        playerPosition.y += state.height;
        state.ready = true;
      };

      const nativeSceneAdd = THREE.Scene.prototype.add;
      THREE.Scene.prototype.add = function (...objects) {
        const result = nativeSceneAdd.apply(this, objects);
        for (const object of objects) capturePlayerCar(object);
        return result;
      };

      // Fallback for a very fast cached load where the car reached the scene before
      // this module's promise resolved. The first matrix update identifies it.
      const nativeUpdateMatrixWorld = THREE.Object3D.prototype.updateMatrixWorld;
      THREE.Object3D.prototype.updateMatrixWorld = function (...args) {
        capturePlayerCar(this);
        return nativeUpdateMatrixWorld.apply(this, args);
      };

      const nativeVectorSet = THREE.Vector3.prototype.set;
      THREE.Vector3.prototype.set = function (x, y, z) {
        if (this === playerPosition || this === cameraPosition) y += state.height;
        return nativeVectorSet.call(this, x, y, z);
      };

      const nativeLookAt = THREE.Object3D.prototype.lookAt;
      THREE.Object3D.prototype.lookAt = function (...args) {
        if (!playerCamera && this.isPerspectiveCamera) {
          playerCamera = this;
          cameraPosition = this.position;
        }

        // Chase, cinematic and orbit cameras use numeric world coordinates and
        // need the lift. Driver/bumper views pass a vector already transformed
        // through the raised car, so they must not receive the offset twice.
        if (this === playerCamera && state.height && typeof args[0] === "number") {
          args = [args[0], args[1] + state.height, args[2]];
        }
        return nativeLookAt.apply(this, args);
      };

      const isTyping = (target) =>
        target instanceof Element &&
        (target.matches("input, textarea, select") || target.isContentEditable);

      addEventListener(
        "keydown",
        (event) => {
          if (event.code !== "KeyB" || event.shiftKey || isTyping(event.target) || !state.ready) return;
          event.preventDefault();
          event.stopImmediatePropagation();
          if (!state.held) state.velocity = Math.max(state.velocity, JUMP_VELOCITY);
          state.held = true;
        },
        true,
      );

      addEventListener(
        "keyup",
        (event) => {
          if (event.code !== "KeyB" || event.shiftKey || isTyping(event.target) || !state.ready) return;
          event.preventDefault();
          event.stopImmediatePropagation();
          state.held = false;
        },
        true,
      );
      addEventListener("blur", () => {
        state.held = false;
      });

      const updateLift = (now) => {
        const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
        lastFrame = now;

        if (state.ready) {
          if (state.held) {
            const ease = 1 - Math.exp(-4 * dt);
            state.velocity += (CLIMB_SPEED - state.velocity) * ease;
          } else {
            state.velocity = Math.max(
              -MAX_FALL_SPEED,
              state.velocity - FALL_ACCELERATION * dt,
            );
          }

          state.height += state.velocity * dt;
          if (state.height <= 0) {
            state.height = 0;
            state.velocity = 0;
          } else if (state.height >= MAX_HEIGHT) {
            state.height = MAX_HEIGHT;
            state.velocity = Math.min(0, state.velocity);
          }
        }

        requestAnimationFrame(updateLift);
      };
      requestAnimationFrame(updateLift);
    })
    .catch((error) => {
      state.error = error instanceof Error ? error.message : String(error);
    });
})();
