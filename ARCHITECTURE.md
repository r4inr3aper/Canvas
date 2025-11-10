# Architecture Overview

This app follows a server-authoritative inverse log model for deterministic rendering and global undo/redo.

## Frontend Layers
- Base Layer: server-confirmed strokes.
- Active Layer: local in-progress stroke for responsiveness.
- Cursor Layer: remote users’ cursors.

### Drawing Pipeline
1. Capture pointer events (Pointer Events for mouse + touch).
2. Decimate points via Ramer–Douglas–Peucker (RDP) to reduce noise.
3. Smooth points (Catmull–Rom to cubic approximation; simplified smoothing available).
4. Draw locally immediately on the Active Layer for responsiveness.
5. Batch-send stroke points every 50–100ms.
6. When server confirms, the stroke moves to Base Layer.

## Server Architecture
- Single source of truth per room.
- Sequential `seq` numbers applied to every operation.
- Maintains operation log (`opLog`) including stroke, undo, and redo ops.
- Undo/Redo are inverse ops referencing `targetOpId` and toggling activity.

### Room State
```
{
  roomId: {
    users: Map<userId, userData>,
    opLog: Op[],
    opIndex: Map<opId, Op>,
    inactive: Set<opId>,
    seq: number
  }
}
```

### Operation Structure
```
{
  seq: number,
  opId: string,
  userId: string,
  tool: 'brush'|'eraser',
  color: string, // #rrggbb
  width: number,
  points: [ [xNorm, yNorm, tMs], ... ],
  type: 'stroke'|'undo'|'redo',
  targetOpId?: string
}
```

## Undo/Redo Strategy
- Undo = append op marking `targetOpId` inactive (tombstone).
- Redo = append op reactivating `targetOpId`.
- Clients re-render from full `opLog`, skipping inactive ops.

## WebSocket Protocol

Client → Server:
- `join_room` → { roomId, userId, name }
- `stroke_start` → { opId, tool, color, width, userId, roomId }
- `stroke_points` → { opId, points: [[x, y, t], ...] }
- `stroke_end` → { opId }
- `cursor_update` → { userId, x, y, tool }
- `undo_request` → { userId, targetOpId? }
- `redo_request` → { userId, targetUndoId? }

Server → Client:
- `user_joined` → { userId, color, name }
- `user_left` → { userId }
- `stroke_update` → { seq, op }
- `cursor_update` → { userId, x, y, tool }
- `undo_applied` → { seq, op }
- `redo_applied` → { seq, op }
- `snapshot` → { ops: [...], lastSeq }

## Rendering Determinism
- Clients rebuild the Base Layer by replaying `opLog` in order.
- Inactive strokes are skipped; eraser strokes use destination-out compositing.