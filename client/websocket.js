// WebSocket client logic: connect, join, send/receive events, manage opLog.

class WebSocketClient {
  constructor(roomId, user, canvasEngine) {
    this.roomId = roomId;
    this.user = user; // { userId, name }
    this.canvas = canvasEngine;
    this.socket = io();
    this.opLog = [];
    this.seq = 0;
    this.userColors = new Map();
    this.localOpIds = new Set();

    this.bindSocket();
  }

  bindSocket() {
    this.socket.on('connect', () => {
      this.socket.emit('join_room', { roomId: this.roomId, userId: this.user.userId, name: this.user.name });
    });

    this.socket.on('snapshot', (snap) => {
      this.seq = snap.lastSeq || 0;
      this.opLog = snap.ops || [];
      this.canvas.applyOps(this.opLog);
    });

    this.socket.on('user_joined', ({ userId, color, name }) => {
      this.userColors.set(userId, color);
      this.updateUserList();
    });

    this.socket.on('user_left', ({ userId }) => {
      this.userColors.delete(userId);
      this.canvas.removeCursor(userId);
      this.updateUserList();
    });

    this.socket.on('cursor_update', ({ userId, x, y, tool }) => {
      const color = this.userColors.get(userId) || '#fff';
      this.canvas.updateCursor(userId, x, y, color, userId, tool);
    });

    this.socket.on('stroke_update', ({ seq, op }) => {
      this.seq = Math.max(this.seq, seq);
      const idx = this.opLog.findIndex(o => o.opId === op.opId);
      if (idx >= 0) this.opLog[idx] = op; else this.opLog.push(op);
      // If this is our local opId, we can clear active layer
      if (this.localOpIds.has(op.opId)) {
        this.canvas.clearActive();
      }
      // draw incrementally
      this.canvas.applyStrokeUpdate(op);
    });

    this.socket.on('undo_applied', ({ seq, op }) => {
      this.seq = Math.max(this.seq, seq);
      this.opLog.push(op);
      this.canvas.applyOps(this.opLog);
    });

    this.socket.on('redo_applied', ({ seq, op }) => {
      this.seq = Math.max(this.seq, seq);
      this.opLog.push(op);
      this.canvas.applyOps(this.opLog);
    });
  }

  updateUserList() {
    const ul = document.getElementById('user-list');
    ul.innerHTML = '';
    for (const [userId, color] of this.userColors.entries()) {
      const li = document.createElement('li');
      const dot = document.createElement('span');
      dot.style.display = 'inline-block';
      dot.style.width = '10px';
      dot.style.height = '10px';
      dot.style.borderRadius = '50%';
      dot.style.background = color;
      const nameSpan = document.createElement('span');
      nameSpan.textContent = userId;
      li.appendChild(dot);
      li.appendChild(nameSpan);
      ul.appendChild(li);
    }
  }

  emitStrokeStart(meta) {
    // meta: { opId, tool, color, width }
    this.localOpIds.add(meta.opId);
    this.socket.emit('stroke_start', { ...meta, userId: this.user.userId, roomId: this.roomId });
  }

  emitStrokePoints(opId, points) {
    if (!points || !points.length) return;
    this.socket.emit('stroke_points', { opId, points });
  }

  emitStrokeEnd(opId) {
    this.socket.emit('stroke_end', { opId });
    // keep localOpIds — we still receive updates for this op
  }

  emitCursor(x, y, tool) {
    this.socket.emit('cursor_update', { userId: this.user.userId, x, y, tool });
  }

  emitUndo(targetOpId) {
    this.socket.emit('undo_request', { userId: this.user.userId, targetOpId });
  }

  emitRedo(targetUndoId) {
    this.socket.emit('redo_request', { userId: this.user.userId, targetUndoId });
  }
}

window.WebSocketClient = WebSocketClient;