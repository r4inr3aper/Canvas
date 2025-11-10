# Collaborative Canvas (Vanilla JS + HTML5 Canvas + Node.js + Socket.io)

A complete, multi-user collaborative drawing web app with real-time synchronization.

Features:
- Brush and eraser tools, color picker, stroke width slider.
- Live stroke sync as users draw (not just after release).
- Global undo/redo across all users with server-authoritative operation log.
- Remote cursor indicators with per-user colors.
- Responsive canvas that scales; touch + mouse support via Pointer Events.
- Deterministic replay via server op log; undo/redo implemented as inverse ops.

## Quick Start

1. Install dependencies:
   - `cd collaborative-canvas`
   - `npm install`

2. Start server:
   - `npm start`

3. Open in browser:
   - `http://localhost:3000/`

Open the URL in multiple tabs to simulate multiple users.

## Stack
- Frontend: Vanilla JavaScript + HTML5 Canvas.
- Backend: Node.js + Express + Socket.io.

## Project Structure

```
collaborative-canvas/
├── client/
│   ├── index.html
│   ├── style.css
│   ├── app.js           # main UI logic & initialization
│   ├── canvas.js        # drawing engine & layers
│   ├── websocket.js     # WebSocket client logic
│   └── utils.js         # helper functions (uuid, smoothing, decimation)
├── server/
│   ├── server.js        # express + socket.io server
│   ├── rooms.js         # room & user management
│   └── drawing-state.js # op log, undo/redo handling
├── package.json
├── tsconfig.json        # present for structure; not required for JS
├── README.md
└── ARCHITECTURE.md
```

## Notes
- No frameworks (React/Vue) or drawing libraries are used.
- Client points are stored normalized to canvas size for responsive scaling.
- Eraser uses `globalCompositeOperation = 'destination-out'` for true erasing.
- Stroke points are batched and streamed every ~50ms to keep latency low.