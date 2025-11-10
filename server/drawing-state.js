// Server-side drawing state helpers and op validation

function createStrokeOp({ opId, userId, tool, color, width }) {
  return {
    seq: 0,
    opId,
    userId,
    tool: tool || 'brush',
    color: color || '#000000',
    width: width || 4,
    points: [],
    type: 'stroke'
  };
}

function appendPoints(op, points) {
  if (!op || op.type !== 'stroke') return op;
  // points are [[nx, ny, t], ...]
  op.points = op.points.concat(points || []);
  return op;
}

function createUndoOp({ userId, targetOpId }) {
  return {
    seq: 0,
    opId: `undo-${Date.now()}-${Math.floor(Math.random()*100000)}`,
    userId,
    type: 'undo',
    targetOpId
  };
}

function createRedoOp({ userId, targetOpId }) {
  return {
    seq: 0,
    opId: `redo-${Date.now()}-${Math.floor(Math.random()*100000)}`,
    userId,
    type: 'redo',
    targetOpId
  };
}

module.exports = {
  createStrokeOp,
  appendPoints,
  createUndoOp,
  createRedoOp,
};