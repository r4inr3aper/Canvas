// Main UI logic & initialization

(function () {
  const roomId = 'default';
  const userId = 'user-' + Math.floor(Math.random() * 10000);
  const userName = userId;

  const baseCanvas = document.getElementById('base-canvas');
  const activeCanvas = document.getElementById('active-canvas');
  const cursorCanvas = document.getElementById('cursor-canvas');

  const engine = new CanvasEngine(baseCanvas, activeCanvas, cursorCanvas);
  const ws = new WebSocketClient(roomId, { userId, name: userName }, engine);

  // UI controls
  const toolBrush = document.getElementById('tool-brush');
  const toolEraser = document.getElementById('tool-eraser');
  const colorPicker = document.getElementById('color-picker');
  const widthSlider = document.getElementById('width-slider');
  const undoBtn = document.getElementById('undo-btn');
  const redoBtn = document.getElementById('redo-btn');

  toolBrush.addEventListener('click', () => {
    toolBrush.classList.add('active');
    toolEraser.classList.remove('active');
    engine.setTool('brush');
    setCursorIcon('brush', engine.width);
  });
  toolEraser.addEventListener('click', () => {
    toolEraser.classList.add('active');
    toolBrush.classList.remove('active');
    engine.setTool('eraser');
    setCursorIcon('eraser', engine.width);
  });

  colorPicker.addEventListener('input', (e) => engine.setColor(e.target.value));
  widthSlider.addEventListener('input', (e) => {
    const w = parseInt(e.target.value, 10);
    engine.setWidth(w);
    // Update cursor hotspot if eraser selected to reflect size
    const currentTool = toolEraser.classList.contains('active') ? 'eraser' : 'brush';
    setCursorIcon(currentTool, w);
  });

  undoBtn.addEventListener('click', () => ws.emitUndo()); // global undo
  redoBtn.addEventListener('click', () => ws.emitRedo()); // global redo

  // Pointer events
  let drawing = false;
  let currentOpId = null;
  let batchedPoints = [];
  const sendBatch = Utils.throttle(() => {
    if (currentOpId && batchedPoints.length) {
      ws.emitStrokePoints(currentOpId, batchedPoints);
      batchedPoints = [];
    }
  }, 60);

  function pointerXY(e) {
    const rect = baseCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    return { x, y, w: rect.width, h: rect.height };
  }

  function onPointerDown(e) {
    e.preventDefault();
    const { x, y, w, h } = pointerXY(e);
    drawing = true;
    currentOpId = Utils.uuidv4();
    engine.setLocalActive({ opId: currentOpId, tool: engine.tool, color: engine.color, width: engine.width });
    const [nx, ny] = Utils.toNorm(x, y, w, h);
    const t = Date.now();
    engine.addLocalPoint(nx, ny, t);
    ws.emitStrokeStart({ opId: currentOpId, tool: engine.tool, color: engine.color, width: engine.width });
    batchedPoints.push([nx, ny, t]);
    sendBatch();
  }

  function onPointerMove(e) {
    const { x, y, w, h } = pointerXY(e);
    ws.emitCursor(x, y, engine.tool);
    if (!drawing) return;
    const [nx, ny] = Utils.toNorm(x, y, w, h);
    const t = Date.now();
    engine.addLocalPoint(nx, ny, t);
    batchedPoints.push([nx, ny, t]);
    sendBatch();
  }

  function onPointerUp(e) {
    if (!drawing) return;
    drawing = false;
    const ended = engine.endLocalActive();
    // Flush any remaining batched points to avoid losing short strokes
    if (currentOpId && batchedPoints.length) {
      ws.emitStrokePoints(currentOpId, batchedPoints);
      batchedPoints = [];
    }
    ws.emitStrokeEnd(currentOpId);
    currentOpId = null;
  }

  activeCanvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);

  // Initialize cursor icon
  setCursorIcon('brush', engine.width);

  function setCursorIcon(tool, width) {
    const cursor = tool === 'eraser' ? eraserCursor(width) : pencilCursor();
    activeCanvas.style.cursor = cursor;
  }

  function pencilCursor() {
    const svg = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path fill="#e6e6e6" d="M3 21l3-.5 11-11-2.5-2.5-11 11z"/><path fill="#ffc107" d="M14.5 5l2.5 2.5l1-1.5l-2.5-2.5z"/></svg>`;
    const url = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
    return `url('${url}') 2 20, crosshair`;
  }

  function eraserCursor(w) {
    const size = Math.max(12, Math.min(32, w * 2));
    const svg = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect x="1" y="1" width="${size-2}" height="${size-2}" rx="4" fill="#ffffff" stroke="#222" stroke-width="2"/></svg>`;
    const url = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
    const hotspot = Math.floor(size/2);
    return `url('${url}') ${hotspot} ${hotspot}, crosshair`;
  }
})();