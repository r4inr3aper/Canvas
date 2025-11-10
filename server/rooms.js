// Room & user management for collaborative drawing

const rooms = new Map(); // roomId -> { users: Map, opLog: [], opIndex: Map, inactive: Set, seq: number, colorCounter: number }

function ensureRoom(roomId) {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, { users: new Map(), opLog: [], opIndex: new Map(), inactive: new Set(), seq: 0, colorCounter: 0 });
  }
  return rooms.get(roomId);
}

function colorForIndex(i) {
  const golden = 137.508;
  const hue = (i * golden) % 360;
  const s = 65, l = 55;
  function hslToHex(h, s, l) {
    s /= 100; l /= 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (0 <= h && h < 60) { r = c; g = x; b = 0; }
    else if (60 <= h && h < 120) { r = x; g = c; b = 0; }
    else if (120 <= h && h < 180) { r = 0; g = c; b = x; }
    else if (180 <= h && h < 240) { r = 0; g = x; b = c; }
    else if (240 <= h && h < 300) { r = x; g = 0; b = c; }
    else { r = c; g = 0; b = x; }
    r = Math.round((r + m) * 255);
    g = Math.round((g + m) * 255);
    b = Math.round((b + m) * 255);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }
  return hslToHex(hue, s, l);
}

function joinRoom(roomId, user) {
  const room = ensureRoom(roomId);
  if (!room.users.has(user.userId)) {
    // Assign a random color for each new user
    const randHue = Math.floor(Math.random() * 360);
    const color = (function hslToHex(h, s, l) {
      s /= 100; l /= 100;
      const c = (1 - Math.abs(2 * l - 1)) * s;
      const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
      const m = l - c / 2;
      let r = 0, g = 0, b = 0;
      if (0 <= h && h < 60) { r = c; g = x; b = 0; }
      else if (60 <= h && h < 120) { r = x; g = c; b = 0; }
      else if (120 <= h && h < 180) { r = 0; g = c; b = x; }
      else if (180 <= h && h < 240) { r = 0; g = x; b = c; }
      else if (240 <= h && h < 300) { r = x; g = 0; b = c; }
      else { r = c; g = 0; b = x; }
      r = Math.round((r + m) * 255);
      g = Math.round((g + m) * 255);
      b = Math.round((b + m) * 255);
      return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
    })(randHue, 65, 55);
    room.users.set(user.userId, { ...user, color });
  }
  return room.users.get(user.userId);
}

function leaveRoom(roomId, userId) {
  const room = ensureRoom(roomId);
  room.users.delete(userId);
}

function addOp(roomId, op) {
  const room = ensureRoom(roomId);
  op.seq = ++room.seq;
  if (op.type === 'stroke') {
    room.opIndex.set(op.opId, op);
  } else if (op.type === 'undo' && op.targetOpId) {
    room.inactive.add(op.targetOpId);
  } else if (op.type === 'redo' && op.targetOpId) {
    room.inactive.delete(op.targetOpId);
  }
  room.opLog.push(op);
  return op;
}

function getSnapshot(roomId) {
  const room = ensureRoom(roomId);
  return { ops: room.opLog, lastSeq: room.seq };
}

function latestActiveOp(roomId) {
  const room = ensureRoom(roomId);
  for (let i = room.opLog.length - 1; i >= 0; i--) {
    const op = room.opLog[i];
    if (op.type === 'stroke' && !room.inactive.has(op.opId) && (op.points && op.points.length)) return op;
  }
  return null;
}

function latestUndoneOp(roomId) {
  const room = ensureRoom(roomId);
  for (let i = room.opLog.length - 1; i >= 0; i--) {
    const op = room.opLog[i];
    if (op.type === 'stroke' && room.inactive.has(op.opId)) return op;
  }
  return null;
}

function latestActiveOpByUser(roomId, userId) {
  const room = ensureRoom(roomId);
  for (let i = room.opLog.length - 1; i >= 0; i--) {
    const op = room.opLog[i];
    if (op.type === 'stroke' && op.userId === userId && !room.inactive.has(op.opId) && (op.points && op.points.length)) {
      return op;
    }
  }
  return null;
}

function latestUndoneOpByUser(roomId, userId) {
  const room = ensureRoom(roomId);
  for (let i = room.opLog.length - 1; i >= 0; i--) {
    const op = room.opLog[i];
    if (op.type === 'stroke' && op.userId === userId && room.inactive.has(op.opId)) {
      return op;
    }
  }
  return null;
}

function isInactive(roomId, opId) {
  const room = ensureRoom(roomId);
  return room.inactive.has(opId);
}

function getOp(roomId, opId) {
  const room = ensureRoom(roomId);
  return room.opIndex.get(opId) || null;
}

module.exports = {
  rooms,
  ensureRoom,
  joinRoom,
  leaveRoom,
  addOp,
  getSnapshot,
  latestActiveOp,
  latestUndoneOp,
  getOp,
  latestActiveOpByUser,
  latestUndoneOpByUser,
  isInactive,
};