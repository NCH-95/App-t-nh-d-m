/**
 * chart-beam.js
 * Canvas-based drawing for beam diagrams, SFD, BMD, Deflection
 */

const COLORS = {
  purple:  '#7c6cff',
  blue:    '#38bdf8',
  green:   '#34d399',
  orange:  '#fb923c',
  red:     '#f87171',
  bg:      '#161b30',
  grid:    'rgba(255,255,255,0.05)',
  axisLine:'rgba(255,255,255,0.15)',
  text:    '#8892b0',
  white:   '#e8eaf6',
};

// Tooltip element
let tooltip = null;
function getTooltip() {
  if (!tooltip) {
    tooltip = document.createElement('div');
    tooltip.className = 'canvas-tooltip';
    tooltip.style.display = 'none';
    document.body.appendChild(tooltip);
  }
  return tooltip;
}

function showTooltip(text, x, y) {
  const t = getTooltip();
  t.textContent = text;
  t.style.display = 'block';
  t.style.left = (x + 14) + 'px';
  t.style.top  = (y - 8)  + 'px';
}

function hideTooltip() {
  const t = getTooltip();
  if (t) t.style.display = 'none';
}

// ── BEAM DIAGRAM ─────────────────────────────────────────────────

function drawBeamDiagram(canvas, params) {
  const { beamType, L, loads } = params;
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.offsetWidth, H = 200;
  canvas.width  = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width  = W + 'px';
  canvas.style.height = H + 'px';
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  const pad = { left: 50, right: 50, top: 40, bottom: 50 };
  const bx = pad.left, bw = W - pad.left - pad.right;
  const by = H / 2 + 10;
  const beamH = 14;

  // ── Background gradient
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#12162a');
  bg.addColorStop(1, '#0d0f1a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // ── Scale (pixels per meter)
  const scale = bw / L;

  // ── Draw loads (above beam)
  for (const ld of loads) {
    if (ld.type === 'P') {
      const px = bx + ld.a * scale;
      drawArrow(ctx, px, by - beamH / 2 - 40, px, by - beamH / 2, COLORS.purple, `${ld.P} kN`);
    } else if (ld.type === 'W') {
      const x1 = bx + ld.a1 * scale;
      const x2 = bx + ld.a2 * scale;
      drawUDL(ctx, x1, x2, by - beamH / 2, ld.w, COLORS.blue);
    } else if (ld.type === 'M') {
      const mx = bx + ld.a * scale;
      drawMomentArc(ctx, mx, by - beamH / 2 - 10, ld.Mo, COLORS.orange);
    }
  }

  // ── Beam body
  const grad = ctx.createLinearGradient(bx, by - beamH / 2, bx, by + beamH / 2);
  grad.addColorStop(0, '#7c6cff');
  grad.addColorStop(1, '#38bdf8');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(bx, by - beamH / 2, bw, beamH, 3);
  ctx.fill();

  // ── Supports
  if (beamType === 'simply') {
    drawPinSupport(ctx, bx, by + beamH / 2, COLORS.blue);
    drawRollerSupport(ctx, bx + bw, by + beamH / 2, COLORS.blue);
  } else if (beamType === 'cantilever') {
    drawFixedSupport(ctx, bx, by - beamH / 2, beamH, 'left');
  } else if (beamType === 'fixedPinned') {
    drawFixedSupport(ctx, bx, by - beamH / 2, beamH, 'left');
    drawPinSupport(ctx, bx + bw, by + beamH / 2, COLORS.blue);
  } else if (beamType === 'fixedFixed') {
    drawFixedSupport(ctx, bx, by - beamH / 2, beamH, 'left');
    drawFixedSupport(ctx, bx + bw, by - beamH / 2, beamH, 'right');
  }

  // ── Dimension line
  ctx.strokeStyle = COLORS.axisLine;
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1;
  const dy = by + beamH / 2 + 28;
  ctx.beginPath(); ctx.moveTo(bx, dy); ctx.lineTo(bx + bw, dy); ctx.stroke();
  ctx.setLineDash([]);
  // end ticks
  ctx.beginPath(); ctx.moveTo(bx, dy - 5); ctx.lineTo(bx, dy + 5); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(bx + bw, dy - 5); ctx.lineTo(bx + bw, dy + 5); ctx.stroke();
  ctx.fillStyle = COLORS.text;
  ctx.font = '11px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`L = ${L} m`, bx + bw / 2, dy + 14);

  // ── X-axis labels every meter
  ctx.fillStyle = COLORS.text;
  ctx.font = '10px JetBrains Mono, monospace';
  ctx.textAlign = 'center';
  for (let xi = 0; xi <= L; xi++) {
    const px = bx + xi * scale;
    ctx.fillText(xi, px, by - beamH / 2 - 48);
  }
  ctx.fillStyle = COLORS.text;
  ctx.font = '10px Inter, sans-serif';
  ctx.fillText('m', bx + bw + 14, by - beamH / 2 - 48);
}

// Draw downward arrow + label
function drawArrow(ctx, x1, y1, x2, y2, color, label) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  // Arrowhead
  const ang = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - 8 * Math.cos(ang - 0.4), y2 - 8 * Math.sin(ang - 0.4));
  ctx.lineTo(x2 - 8 * Math.cos(ang + 0.4), y2 - 8 * Math.sin(ang + 0.4));
  ctx.closePath(); ctx.fill();
  // Label
  if (label) {
    ctx.font = 'bold 11px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, x1, y1 - 5);
  }
  ctx.restore();
}

// Draw UDL arrows
function drawUDL(ctx, x1, x2, y, w, color) {
  ctx.save();
  // Top line
  const topY = y - 40;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x1, topY); ctx.lineTo(x2, topY); ctx.stroke();
  // Arrows every ~30px
  const step = 28;
  const n = Math.max(2, Math.floor((x2 - x1) / step));
  for (let i = 0; i <= n; i++) {
    const xi = x1 + (x2 - x1) * i / n;
    drawArrow(ctx, xi, topY, xi, y - 1, color, null);
  }
  // Label
  ctx.font = 'bold 11px JetBrains Mono, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${w} kN/m`, (x1 + x2) / 2, topY - 6);
  ctx.restore();
}

// Draw moment arc
function drawMomentArc(ctx, x, y, Mo, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y, 16, 0.3, 2 * Math.PI - 0.3);
  ctx.stroke();
  // Arrow tip
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + 16, y - 0.3 * 16);
  ctx.lineTo(x + 16 - 7, y - 7);
  ctx.lineTo(x + 16 + 2, y - 10);
  ctx.closePath(); ctx.fill();
  ctx.font = 'bold 10px JetBrains Mono, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = color;
  ctx.fillText(`${Mo} kN·m`, x, y - 24);
  ctx.restore();
}

// Pin support (triangle)
function drawPinSupport(ctx, x, y, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - 12, y + 20);
  ctx.lineTo(x + 12, y + 20);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - 16, y + 22); ctx.lineTo(x + 16, y + 22); ctx.stroke();
  ctx.restore();
}

// Roller support
function drawRollerSupport(ctx, x, y, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - 12, y + 18);
  ctx.lineTo(x + 12, y + 18);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - 9, y + 22, 3.5, 0, 2 * Math.PI);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 9, y + 22, 3.5, 0, 2 * Math.PI);
  ctx.fill();
  ctx.restore();
}

// Fixed wall support
function drawFixedSupport(ctx, x, y, beamH, side) {
  ctx.save();
  const w = 12, h = beamH + 24;
  ctx.fillStyle = 'rgba(124,108,255,0.25)';
  ctx.strokeStyle = COLORS.purple;
  ctx.lineWidth = 2;
  if (side === 'left') {
    ctx.fillRect(x - w, y, w, h);
    ctx.strokeRect(x - w, y, w, h);
    // Hatch lines
    ctx.strokeStyle = 'rgba(124,108,255,0.4)';
    ctx.lineWidth = 1;
    for (let i = 0; i < h; i += 6) {
      ctx.beginPath(); ctx.moveTo(x - w, y + i); ctx.lineTo(x - 2, y + i + 4); ctx.stroke();
    }
  } else {
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(124,108,255,0.4)';
    ctx.lineWidth = 1;
    for (let i = 0; i < h; i += 6) {
      ctx.beginPath(); ctx.moveTo(x + w, y + i); ctx.lineTo(x + 2, y + i + 4); ctx.stroke();
    }
  }
  ctx.restore();
}

// ── GENERIC DIAGRAM (SFD / BMD / Deflection) ────────────────────

function drawDiagram(canvas, xs, ys, options) {
  const {
    colorFill = COLORS.purple,
    colorStroke = COLORS.purple,
    label = '',
    unitLabel = '',
    fillGradient = true,
    showZeroLine = true,
  } = options;

  const dpr = window.devicePixelRatio || 1;
  const W = canvas.offsetWidth, H = 220;
  canvas.width  = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width  = W + 'px';
  canvas.style.height = H + 'px';
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  // Background
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#12162a');
  bg.addColorStop(1, '#0d0f1a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const pad = { left: 55, right: 20, top: 20, bottom: 35 };
  const cW = W - pad.left - pad.right;
  const cH = H - pad.top - pad.bottom;

  const maxY = Math.max(...ys.map(Math.abs), 1e-9);
  const yMin = Math.min(...ys);
  const yMax = Math.max(...ys);
  const L = xs[xs.length - 1];

  // Helper: canvas coords
  const cx = (x) => pad.left + (x / L) * cW;
  const cy = (y) => pad.top + cH / 2 - (y / (maxY * 1.15)) * (cH / 2);

  // ── Grid lines
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 6]);
  const nGrid = 4;
  for (let i = 1; i < nGrid; i++) {
    const gy = pad.top + cH * i / nGrid;
    ctx.beginPath(); ctx.moveTo(pad.left, gy); ctx.lineTo(W - pad.right, gy); ctx.stroke();
  }
  // Vertical grids
  const nVGrid = Math.min(10, xs.length - 1);
  for (let i = 1; i < nVGrid; i++) {
    const gx = pad.left + cW * i / nVGrid;
    ctx.beginPath(); ctx.moveTo(gx, pad.top); ctx.lineTo(gx, pad.top + cH); ctx.stroke();
  }
  ctx.setLineDash([]);

  // ── Zero line
  if (showZeroLine) {
    const zy = cy(0);
    ctx.strokeStyle = COLORS.axisLine;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(pad.left, zy); ctx.lineTo(W - pad.right, zy); ctx.stroke();
  }

  // ── Y-axis
  ctx.strokeStyle = COLORS.axisLine;
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(pad.left, pad.top); ctx.lineTo(pad.left, pad.top + cH); ctx.stroke();

  // ── Y-axis labels
  ctx.fillStyle = COLORS.text;
  ctx.font = '9.5px JetBrains Mono, monospace';
  ctx.textAlign = 'right';
  const nTicks = 4;
  for (let i = 0; i <= nTicks; i++) {
    const val = yMin + (yMax - yMin) * i / nTicks;
    const gy = cy(val);
    ctx.fillText(fmt(val), pad.left - 5, gy + 4);
    ctx.strokeStyle = COLORS.axisLine;
    ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(pad.left - 3, gy); ctx.lineTo(pad.left, gy); ctx.stroke();
  }

  // ── X-axis labels
  ctx.fillStyle = COLORS.text;
  ctx.font = '9.5px JetBrains Mono, monospace';
  ctx.textAlign = 'center';
  const nXLabels = Math.min(Math.floor(L) + 1, 11);
  for (let i = 0; i < nXLabels; i++) {
    const xi = L * i / (nXLabels - 1);
    const gx = cx(xi);
    ctx.fillText(fmt1(xi), gx, H - pad.bottom + 14);
  }
  ctx.fillText('m', W - pad.right + 8, H - pad.bottom + 14);

  // ── Fill area
  if (fillGradient && ys.length > 1) {
    const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + cH);
    grad.addColorStop(0, colorFill + '55');
    grad.addColorStop(1, colorFill + '08');

    ctx.beginPath();
    ctx.moveTo(cx(xs[0]), cy(0));
    for (let i = 0; i < xs.length; i++) {
      ctx.lineTo(cx(xs[i]), cy(ys[i]));
    }
    ctx.lineTo(cx(xs[xs.length - 1]), cy(0));
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
  }

  // ── Main curve
  ctx.beginPath();
  ctx.moveTo(cx(xs[0]), cy(ys[0]));
  for (let i = 1; i < xs.length; i++) {
    ctx.lineTo(cx(xs[i]), cy(ys[i]));
  }
  ctx.strokeStyle = colorStroke;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // ── Highlight max/min
  const iMax = ys.map(Math.abs).indexOf(Math.max(...ys.map(Math.abs)));
  const xMax = xs[iMax], yMaxVal = ys[iMax];
  const pxMax = cx(xMax), pyMax = cy(yMaxVal);

  ctx.beginPath();
  ctx.arc(pxMax, pyMax, 5, 0, 2 * Math.PI);
  ctx.fillStyle = colorStroke;
  ctx.fill();

  ctx.fillStyle = COLORS.white;
  ctx.font = 'bold 10px JetBrains Mono, monospace';
  ctx.textAlign = yMaxVal > 0 ? 'center' : 'center';
  const labelY = yMaxVal > 0 ? pyMax - 10 : pyMax + 18;
  ctx.fillText(`${fmt(yMaxVal)} ${unitLabel}`, pxMax, labelY);

  // ── Interactive tooltip
  canvas._chartData = { xs, ys, cx, cy, L, unitLabel };
}

// Attach mouse move events to canvases
function attachCanvasHover(canvas) {
  canvas.addEventListener('mousemove', (e) => {
    const data = canvas._chartData;
    if (!data) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const pad_left = 55;
    const cW = canvas.offsetWidth - 55 - 20;
    const xVal = (mx - pad_left) / cW * data.L;
    if (xVal < 0 || xVal > data.L) { hideTooltip(); return; }
    // Find nearest point
    let best = 0, bestDist = Infinity;
    for (let i = 0; i < data.xs.length; i++) {
      const d = Math.abs(data.xs[i] - xVal);
      if (d < bestDist) { bestDist = d; best = i; }
    }
    const yVal = data.ys[best];
    showTooltip(`x = ${data.xs[best].toFixed(2)} m  |  ${fmt(yVal)} ${data.unitLabel}`, e.clientX, e.clientY);
  });
  canvas.addEventListener('mouseleave', hideTooltip);
}

// ── HELPERS ──────────────────────────────────────────────────────

function fmt(v)  { return Math.abs(v) < 0.001 ? '0' : v.toFixed(2); }
function fmt1(v) { return v % 1 === 0 ? v.toFixed(0) : v.toFixed(1); }
