// Free look while driving. Pointer drags accumulate an angle. A stick or glance key
// holds an angle relative to the car. Letting go brings the view back to the road.
// Holding X (a pad's right-stick click, gamepad.js) looks straight back, cutting there and back rather than swinging round.
export function cameraLook(canvas, enabled) {
  let pointer = null, lastX = 0, lastY = 0, targetYaw = 0, targetPitch = 0, back = false;
  const angle = { yaw: 0, pitch: 0 };
  const limit = (x, max) => Math.max(-max, Math.min(max, x));
  function reset() {
    if (pointer !== null && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    pointer = null; back = false;
    angle.yaw = angle.pitch = targetYaw = targetPitch = 0;
  }
  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', e => {
    if (!enabled() || pointer !== null || e.button !== 0) return;
    pointer = e.pointerId;
    lastX = e.clientX; lastY = e.clientY;
    targetYaw = angle.yaw; targetPitch = angle.pitch;
    canvas.setPointerCapture(pointer);
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== pointer) return;
    if (!enabled()) { reset(); return; }
    targetYaw = limit(targetYaw - (e.clientX - lastX) * 0.009, Math.PI);
    targetPitch = limit(targetPitch - (e.clientY - lastY) * 0.006, 0.65);
    lastX = e.clientX; lastY = e.clientY;
  });
  function release(e) { if (e.pointerId === pointer) pointer = null; }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(event, release);
  canvas.ownerDocument.defaultView.addEventListener('blur', reset);
  return {
    reset,
    update(dt, keys, pad) {
      if (!enabled()) { reset(); return angle; }
      if (pointer === null) {
        const glance = Number(!!keys.BracketLeft) - Number(!!keys.BracketRight);
        if (!!keys.KeyX !== back) { back = !!keys.KeyX; angle.yaw = back ? Math.PI : 0; angle.pitch = 0; } // (a cut)
        targetYaw = back ? Math.PI : glance ? glance * Math.PI / 2 : -(pad?.lookX || 0) * Math.PI;
        targetPitch = back ? 0 : -(pad?.lookY || 0) * 0.65;
      }
      const rate = pointer !== null || targetYaw || targetPitch ? 18 : 5;
      const blend = 1 - Math.exp(-rate * dt);
      angle.yaw += (targetYaw - angle.yaw) * blend;
      angle.pitch += (targetPitch - angle.pitch) * blend;
      return angle;
    }
  };
}
