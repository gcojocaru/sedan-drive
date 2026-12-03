// Membership lasts for one relay connection. A canceled join can still receive a reply:
// consume that reply and leave its heat before allowing another create on the same connection.
export function raceSession(getLink, onState, onError) {
  let heat = null, pending = null, leaving = null;
  function send(message) { return !!getLink()?.raceCommand(message); }
  function leaveState(state) {
    if (send({ op: 'leave', heat: state.heat, round: state.round })) leaving = state.heat;
  }
  return {
    get heat() { return heat; },
    get pending() { return !!pending && !pending.canceled; },
    enter(command) {
      if (heat || pending || leaving || !send(command)) return false;
      pending = { command, canceled: false };
      return true;
    },
    action(op) { return heat && send({ op, heat: heat.heat, round: heat.round }); },
    receive(msg) {
      if (msg.op === 'left') {
        if (leaving === msg.heat) leaving = null;
        return;
      }
      if (msg.op === 'error') {
        const canceled = pending?.canceled;
        pending = null;
        if (!canceled) onError(msg.message);
        return;
      }
      if (!heat && !pending) return;
      if (heat && msg.heat !== heat.heat) return;
      if (pending?.command.heat && pending.command.heat !== msg.heat) return;
      if (pending?.canceled) {
        pending = null;
        leaveState(msg);
        return;
      }
      const previous = heat;
      pending = null;
      heat = msg;
      onState(msg, previous);
    },
    leave() {
      if (pending) pending.canceled = true;
      if (heat) leaveState(heat);
      heat = null;
    },
    disconnect() {
      const active = !!heat || (!!pending && !pending.canceled);
      heat = null;
      pending = null;
      leaving = null;
      return active;
    }
  };
}

// Map the gate's endpoints, rather than assuming the local projection has a uniform scale.
export function sharedGate(g, project) {
  const [ax, az] = project(g.x + g.nz * g.halfWidth, g.z - g.nx * g.halfWidth);
  const [bx, bz] = project(g.x - g.nz * g.halfWidth, g.z + g.nx * g.halfWidth);
  const width = Math.hypot(bx - ax, bz - az);
  return [(ax + bx) / 2, (az + bz) / 2, (bz - az) / width, (ax - bx) / width, width / 2];
}
