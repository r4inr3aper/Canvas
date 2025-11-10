// CanvasEngine: manages base, active, and cursor layers; rendering and replay.

class CanvasEngine {
  constructor(baseCanvas, activeCanvas, cursorCanvas) {
    this.baseCanvas = baseCanvas;
    this.activeCanvas = activeCanvas;
    this.cursorCanvas = cursorCanvas;
    this.baseCtx = baseCanvas.getContext('2d');
    this.activeCtx = activeCanvas.getContext('2d');
    this.cursorCtx = cursorCanvas.getContext('2d');

    this.tool = 'brush';
    this.color = '#ff4d4d';
    this.width = 6;

    this.opLog = [];
    this.inactive = new Set();
    this.remoteCursors = new Map();
    this.localActive = null; // { opId, points: [[nx,ny,t],...], tool, color, width }

    this.cssW = 0;
    this.cssH = 0;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const rect = document.getElementById('canvas-container').getBoundingClientRect();
    const w = Math.floor(rect.width);
    const h = Math.floor(rect.height);
    const dpr = window.devicePixelRatio || 1;
    this.cssW = w;
    this.cssH = h;
    [this.baseCanvas, this.activeCanvas, this.cursorCanvas].forEach(c => { c.width = Math.max(1, Math.floor(w * dpr)); c.height = Math.max(1, Math.floor(h * dpr)); });
    // scale contexts to device pixel ratio for crisp rendering
    [this.baseCtx, this.activeCtx, this.cursorCtx].forEach(ctx => { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); });
    this.redrawAll();
  }

  setTool(tool) { this.tool = tool; }
  setColor(color) { this.color = color; }
  setWidth(width) { this.width = width; }

  clearActive() {
    this.activeCtx.clearRect(0, 0, this.activeCanvas.width, this.activeCanvas.height);
  }

  clearBase() {
    this.baseCtx.clearRect(0, 0, this.baseCanvas.width, this.baseCanvas.height);
  }

  redrawAll() {
    this.clearBase();
    this.applyOps(this.opLog);
    this.redrawCursors();
    if (this.localActive) this.drawStroke(this.activeCtx, this.localActive, true);
  }

  applyOps(ops) {
    // Two-pass replay for deterministic undo/redo
    // Pass 1: compute inactive set
    this.inactive = new Set();
    this.opLog = ops.slice();
    for (const op of this.opLog) {
      if (op.type === 'undo' && op.targetOpId) {
        this.inactive.add(op.targetOpId);
      } else if (op.type === 'redo' && op.targetOpId) {
        this.inactive.delete(op.targetOpId);
      }
    }
    // Pass 2: clear and draw only active strokes
    this.clearBase();
    for (const op of this.opLog) {
      if (op.type === 'stroke' && !this.inactive.has(op.opId)) {
        this.drawStroke(this.baseCtx, op, false);
      }
    }
  }

  applyStrokeUpdate(op) {
    // Draw only the new points incrementally if active
    if (op.type !== 'stroke') return;
    if (this.inactive.has(op.opId)) return;
    this.drawStroke(this.baseCtx, op, false);
  }

  drawStroke(ctx, op, isActiveLayer) {
    const w = this.cssW;
    const h = this.cssH;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = op.width || this.width;
    if (op.tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = op.color || this.color;
    }
    const pts = op.points || [];
    if (pts.length < 2) {
      // dot
      if (pts.length === 1) {
        const [nx, ny] = pts[0];
        const [x, y] = Utils.fromNorm(nx, ny, w, h);
        ctx.beginPath(); ctx.arc(x, y, ctx.lineWidth / 2, 0, Math.PI * 2); ctx.fillStyle = ctx.strokeStyle; ctx.fill();
      }
      ctx.restore();
      return;
    }
    // Optionally decimate + smooth for active layer rendering
    const rawXY = pts.map(p => [p[0], p[1], p[2]]);
    const decimated = isActiveLayer ? Utils.rdp(rawXY, 0.002) : rawXY;
    const smoothPts = isActiveLayer ? Utils.smooth(decimated, 0.5, 8) : decimated;

    ctx.beginPath();
    let [sx, sy] = Utils.fromNorm(smoothPts[0][0], smoothPts[0][1], w, h);
    ctx.moveTo(sx, sy);
    for (let i = 1; i < smoothPts.length; i++) {
      const [nx, ny] = smoothPts[i];
      const [x, y] = Utils.fromNorm(nx, ny, w, h);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  setLocalActive(meta) {
    this.localActive = { ...meta, points: [] };
  }

  addLocalPoint(nx, ny, t) {
    if (!this.localActive) return;
    this.localActive.points.push([nx, ny, t]);
    this.clearActive();
    this.drawStroke(this.activeCtx, this.localActive, true);
  }

  endLocalActive() {
    this.clearActive();
    const ended = this.localActive;
    this.localActive = null;
    return ended; // caller can commit
  }

  updateCursor(userId, x, y, color, name, tool) {
    this.remoteCursors.set(userId, { x, y, color, name, tool });
    this.redrawCursors();
  }

  removeCursor(userId) {
    this.remoteCursors.delete(userId);
    this.redrawCursors();
  }

  redrawCursors() {
    const ctx = this.cursorCtx;
    const w = this.cssW;
    const h = this.cssH;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    for (const [userId, cur] of this.remoteCursors.entries()) {
      const tool = cur.tool || 'brush';
      const baseX = cur.x;
      const baseY = cur.y;
      // cursor marker
      ctx.beginPath();
      ctx.fillStyle = cur.color || '#fff';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2;
      ctx.arc(baseX, baseY, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // tool icon
      if (tool === 'eraser') {
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.rect(baseX + 10, baseY - 6, 12, 12);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        // pencil icon
        ctx.save();
        ctx.translate(baseX + 10, baseY - 5);
        ctx.rotate(-0.2);
        ctx.beginPath();
        ctx.strokeStyle = '#e6e6e6';
        ctx.lineWidth = 2;
        ctx.moveTo(0, 0);
        ctx.lineTo(14, 6);
        ctx.stroke();
        ctx.beginPath();
        ctx.fillStyle = '#ffc107';
        ctx.moveTo(14, 6); ctx.lineTo(10, 9); ctx.lineTo(11, 5); ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      if (cur.name) {
        ctx.font = '12px sans-serif';
        ctx.fillStyle = '#fff';
        ctx.fillText(cur.name, baseX + 26, baseY + 4);
      }
    }
    ctx.restore();
  }
}

window.CanvasEngine = CanvasEngine;