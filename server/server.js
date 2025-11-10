const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { createStrokeOp, appendPoints, createUndoOp, createRedoOp } = require('./drawing-state');
const { ensureRoom, joinRoom, leaveRoom, addOp, getSnapshot, latestActiveOpByUser, latestUndoneOpByUser, getOp, isInactive } = require('./rooms');

const PORT = process.env.PORT || 3000;

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Serve client statics with basic caching for production
app.use(express.static(path.join(__dirname, '../client'), { maxAge: '1d' }));

io.on('connection', (socket) => {
  let roomId = null;
  let currentUser = null;

  socket.on('join_room', ({ roomId: rId, userId, name }) => {
    roomId = rId || 'default';
    ensureRoom(roomId);
    if (!userId) return; // require userId
    currentUser = joinRoom(roomId, { userId, name });
    socket.join(roomId);
    // notify others
    io.to(roomId).emit('user_joined', { userId: currentUser.userId, color: currentUser.color, name: currentUser.name });
    // send snapshot to this user
    const snap = getSnapshot(roomId);
    socket.emit('snapshot', snap);
  });

  socket.on('stroke_start', (payload) => {
    if (!roomId) return;
    if (!payload || !payload.opId || !payload.userId || !payload.tool) return;
    const op = createStrokeOp(payload);
    const stamped = addOp(roomId, op);
    io.to(roomId).emit('stroke_update', { seq: stamped.seq, op: stamped });
  });

  socket.on('stroke_points', ({ opId, points }) => {
    if (!roomId) return;
    if (!Array.isArray(points) || points.length === 0) return;
    const op = getOp(roomId, opId);
    if (!op) return;
    appendPoints(op, points);
    io.to(roomId).emit('stroke_update', { seq: op.seq, op });
  });

  socket.on('stroke_end', ({ opId }) => {
    // no-op: strokes are drawn incrementally; end used for client-side state
  });

  socket.on('cursor_update', ({ userId, x, y, tool }) => {
    if (!roomId) return;
    socket.to(roomId).emit('cursor_update', { userId, x, y, tool });
  });

  socket.on('undo_request', ({ userId, targetOpId }) => {
    if (!roomId) return;
    let target = targetOpId ? getOp(roomId, targetOpId) : latestActiveOpByUser(roomId, userId);
    if (!target) return;
    // Enforce per-user undo: cannot undo others' strokes
    if (target.userId !== userId) return;
    const undo = createUndoOp({ userId, targetOpId: target.opId });
    const stamped = addOp(roomId, undo);
    io.to(roomId).emit('undo_applied', { seq: stamped.seq, op: stamped });
  });

  socket.on('redo_request', ({ userId, targetUndoId }) => {
    if (!roomId) return;
    let target = null;
    if (targetUndoId) {
      const candidate = getOp(roomId, targetUndoId);
      if (!candidate) return;
      // Must belong to requester and currently be inactive
      if (candidate.userId !== userId) return;
      if (!isInactive(roomId, candidate.opId)) return;
      target = candidate;
    } else {
      target = latestUndoneOpByUser(roomId, userId);
    }
    if (!target) return;
    const redo = createRedoOp({ userId, targetOpId: target.opId });
    const stamped = addOp(roomId, redo);
    io.to(roomId).emit('redo_applied', { seq: stamped.seq, op: stamped });
  });

  socket.on('disconnect', () => {
    if (roomId && currentUser) {
      leaveRoom(roomId, currentUser.userId);
      io.to(roomId).emit('user_left', { userId: currentUser.userId });
    }
  });
});

server.listen(PORT, () => {
  console.log(`Collaborative Canvas server listening on http://localhost:${PORT}`);
});