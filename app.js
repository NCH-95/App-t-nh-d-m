/**
 * app.js
 * Main controller for BeamCalc Pro
 */

// ── State ─────────────────────────────────────────────────────────
let loads = [];
let loadCounter = 0;
const MATERIALS = {
  steel:    210000,
  concrete: 30000,
  wood:     12000,
};

// ── Init ──────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initBeamTypeButtons();
  initSectionType();
  initMaterial();
  addLoad(); // default: one point load
  updateSectionProps();
  drawInitialBeam();
  attachCanvasHover(document.getElementById('sfdCanvas'));
  attachCanvasHover(document.getElementById('bmdCanvas'));
  attachCanvasHover(document.getElementById('deflCanvas'));

  document.getElementById('btn-calculate').addEventListener('click', calculate);
  document.getElementById('btn-add-load').addEventListener('click', addLoad);
  document.getElementById('btn-add-load-2').addEventListener('click', addLoad);
  document.getElementById('beamLength').addEventListener('input', drawInitialBeam);
});

// ── Beam Type Buttons ─────────────────────────────────────────────
function initBeamTypeButtons() {
  const btns = document.querySelectorAll('.beam-type-btn');
  btns.forEach(btn => {
    btn.addEventListener('click', () => {
      btns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      drawInitialBeam();
    });
  });
}

function getBeamType() {
  const checked = document.querySelector('input[name="beamType"]:checked');
  return checked ? checked.value : 'simply';
}

// ── Section Type ──────────────────────────────────────────────────
function initSectionType() {
  const sel = document.getElementById('sectionType');
  sel.addEventListener('change', () => {
    const t = sel.value;
    document.getElementById('section-rect-inputs').classList.toggle('hidden', t !== 'rect');
    document.getElementById('section-circle-inputs').classList.toggle('hidden', t !== 'circle');
    document.getElementById('section-ibeam-inputs').classList.toggle('hidden', t !== 'ibeam');
    updateSectionProps();
  });
  // input changes
  ['secWidth','secHeight','secDiameter','ibH','ibB','ibTf','ibTw'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', updateSectionProps);
  });
}

function getSectionDims() {
  const t = document.getElementById('sectionType').value;
  if (t === 'rect') {
    return { type: 'rect', b: +document.getElementById('secWidth').value, h: +document.getElementById('secHeight').value };
  } else if (t === 'circle') {
    return { type: 'circle', D: +document.getElementById('secDiameter').value };
  } else {
    return {
      type: 'ibeam',
      H: +document.getElementById('ibH').value,
      B: +document.getElementById('ibB').value,
      tf: +document.getElementById('ibTf').value,
      tw: +document.getElementById('ibTw').value,
    };
  }
}

function updateSectionProps() {
  const dims = getSectionDims();
  const props = BeamCalculator.sectionProps(dims.type, dims);
  const fmtE = (v, unit) => {
    if (unit === 'm4') return (v * 1e8).toFixed(2) + ' cm⁴';
    if (unit === 'm3') return (v * 1e6).toFixed(2) + ' cm³';
    if (unit === 'm2') return (v * 1e4).toFixed(2) + ' cm²';
    return v.toExponential(3);
  };
  document.getElementById('propI').textContent = fmtE(props.I, 'm4');
  document.getElementById('propW').textContent = fmtE(props.W, 'm3');
  document.getElementById('propA').textContent = fmtE(props.A, 'm2');
}

// ── Material ──────────────────────────────────────────────────────
function initMaterial() {
  const sel = document.getElementById('materialType');
  const mod = document.getElementById('modulus');
  sel.addEventListener('change', () => {
    const val = sel.value;
    if (val !== 'custom') {
      mod.value = MATERIALS[val];
      mod.readOnly = true;
    } else {
      mod.readOnly = false;
    }
  });
  mod.readOnly = true;
}

function getEI() {
  const E = +document.getElementById('modulus').value; // MPa
  const dims = getSectionDims();
  const { I } = BeamCalculator.sectionProps(dims.type, dims); // m⁴
  const E_Pa = E * 1e6; // Pa
  return E_Pa * I; // N·m²
}

// ── Loads ─────────────────────────────────────────────────────────
function addLoad() {
  loadCounter++;
  const L = +document.getElementById('beamLength').value || 6;
  const load = { id: loadCounter, type: 'P', P: 10, a: L / 2, w: 5, a1: 0, a2: L, Mo: 10 };
  loads.push(load);
  renderLoads();
  drawInitialBeam();
}

function removeLoad(id) {
  loads = loads.filter(l => l.id !== id);
  renderLoads();
  drawInitialBeam();
}

function renderLoads() {
  const container = document.getElementById('loads-list');
  container.innerHTML = '';
  loads.forEach((ld, idx) => {
    const div = document.createElement('div');
    div.className = 'load-item';
    div.id = `load-item-${ld.id}`;
    div.innerHTML = buildLoadHTML(ld, idx);
    container.appendChild(div);
    // Events
    div.querySelector('.load-select').addEventListener('change', e => {
      ld.type = e.target.value;
      loads[idx].type = e.target.value;
      renderLoads();
      drawInitialBeam();
    });
    div.querySelector('.btn-remove').addEventListener('click', () => removeLoad(ld.id));
    // Input events
    div.querySelectorAll('.load-field input').forEach(inp => {
      inp.addEventListener('input', e => {
        const key = inp.dataset.key;
        loads[idx][key] = +inp.value;
        drawInitialBeam();
      });
    });
  });
}

function buildLoadHTML(ld, idx) {
  const types = { P: 'Tải tập trung', W: 'Tải phân bố đều', M: 'Mô men tập trung' };
  const L = +document.getElementById('beamLength').value || 6;

  let inputsHTML = '';
  if (ld.type === 'P') {
    inputsHTML = `
      <div class="load-row">
        <div class="load-field">
          <label>P (lực)</label>
          <div class="input-with-unit"><input type="number" class="form-input" data-key="P" value="${ld.P}" step="1"/><span class="unit">kN</span></div>
        </div>
        <div class="load-field">
          <label>a (vị trí)</label>
          <div class="input-with-unit"><input type="number" class="form-input" data-key="a" value="${ld.a}" min="0" max="${L}" step="0.1"/><span class="unit">m</span></div>
        </div>
      </div>`;
  } else if (ld.type === 'W') {
    inputsHTML = `
      <div class="load-row">
        <div class="load-field">
          <label>w (cường độ)</label>
          <div class="input-with-unit"><input type="number" class="form-input" data-key="w" value="${ld.w}" step="0.5"/><span class="unit">kN/m</span></div>
        </div>
        <div class="load-field">
          <label>Từ a₁</label>
          <div class="input-with-unit"><input type="number" class="form-input" data-key="a1" value="${ld.a1}" min="0" max="${L}" step="0.1"/><span class="unit">m</span></div>
        </div>
      </div>
      <div class="load-row">
        <div class="load-field" style="grid-column:1/-1">
          <label>Đến a₂</label>
          <div class="input-with-unit"><input type="number" class="form-input" data-key="a2" value="${ld.a2}" min="0" max="${L}" step="0.1"/><span class="unit">m</span></div>
        </div>
      </div>`;
  } else if (ld.type === 'M') {
    inputsHTML = `
      <div class="load-row">
        <div class="load-field">
          <label>M₀ (mô men)</label>
          <div class="input-with-unit"><input type="number" class="form-input" data-key="Mo" value="${ld.Mo}" step="1"/><span class="unit">kN·m</span></div>
        </div>
        <div class="load-field">
          <label>a (vị trí)</label>
          <div class="input-with-unit"><input type="number" class="form-input" data-key="a" value="${ld.a}" min="0" max="${L}" step="0.1"/><span class="unit">m</span></div>
        </div>
      </div>`;
  }

  const tagClass = { P: 'load-type-P', W: 'load-type-W', M: 'load-type-M' }[ld.type];
  return `
    <div class="load-header">
      <span class="load-title">Tải #${idx + 1}</span>
      <span class="load-type-indicator ${tagClass}">${ld.type}</span>
      <button class="btn-remove" title="Xóa tải này">✕</button>
    </div>
    <select class="load-select">
      ${Object.entries(types).map(([v, l]) => `<option value="${v}" ${ld.type === v ? 'selected' : ''}>${l}</option>`).join('')}
    </select>
    <div class="load-inputs">${inputsHTML}</div>`;
}

// ── Draw Initial Beam ─────────────────────────────────────────────
function drawInitialBeam() {
  const canvas = document.getElementById('beamCanvas');
  const L = +document.getElementById('beamLength').value || 6;
  const beamType = getBeamType();
  drawBeamDiagram(canvas, { beamType, L, loads });
}

// ── Calculate ─────────────────────────────────────────────────────
function calculate() {
  const L = +document.getElementById('beamLength').value;
  if (!L || L <= 0) { alert('Chiều dài dầm phải > 0!'); return; }
  if (loads.length === 0) { alert('Vui lòng thêm ít nhất một tải trọng!'); return; }

  const beamType = getBeamType();
  const EI = getEI();
  const dims = getSectionDims();
  const props = BeamCalculator.sectionProps(dims.type, dims);
  const W_sec = props.W; // m³
  const E_MPa = +document.getElementById('modulus').value;

  const calc = new BeamCalculator();
  let result;
  try {
    result = calc.calculate({ beamType, L, loads, EI });
  } catch (e) {
    alert('Lỗi tính toán: ' + e.message);
    return;
  }

  const { reactions, xs, shear, moment, deflection, Vmax, Mmax, ymax, xMmax } = result;

  // Convert deflection from m to mm
  const deflMM = deflection.map(v => v * 1000);

  // ── Show result cards
  ['results-card', 'sfd-card', 'bmd-card', 'deflection-card', 'stress-card'].forEach(id => {
    document.getElementById(id).classList.remove('hidden');
  });
  document.getElementById('placeholder-state').classList.add('hidden');

  // ── Results summary
  renderResults(reactions, beamType, Vmax, Mmax, ymax * 1000, xMmax, L);

  // ── Draw SFD
  drawDiagram(document.getElementById('sfdCanvas'), xs, shear, {
    colorFill: '#7c6cff', colorStroke: '#7c6cff', unitLabel: 'kN',
  });

  // ── Draw BMD
  drawDiagram(document.getElementById('bmdCanvas'), xs, moment, {
    colorFill: '#38bdf8', colorStroke: '#38bdf8', unitLabel: 'kN·m',
  });

  // ── Draw Deflection
  drawDiagram(document.getElementById('deflCanvas'), xs, deflMM.map(v => -v), {
    colorFill: '#34d399', colorStroke: '#34d399', unitLabel: 'mm',
  });

  // ── Stress check
  const sigma_max = (Mmax * 1000) / W_sec / 1e6; // MPa  (Mmax in kN·m → N·m, W in m³ → Pa → MPa)
  renderStress(sigma_max, E_MPa, dims.type);

  // Scroll to results
  document.getElementById('results-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ── Render Results Grid ───────────────────────────────────────────
function renderResults(reactions, beamType, Vmax, Mmax, ymaxMM, xMmax, L) {
  const grid = document.getElementById('results-grid');
  const items = [];

  // Reactions
  items.push({ label: 'Phản lực RA', value: reactions.RA.toFixed(3), unit: 'kN', delay: 0 });
  if (beamType !== 'cantilever') {
    items.push({ label: 'Phản lực RB', value: reactions.RB.toFixed(3), unit: 'kN', delay: 1 });
  }
  if (beamType === 'cantilever' || beamType === 'fixedPinned' || beamType === 'fixedFixed') {
    items.push({ label: 'Mô men ngàm MA', value: reactions.MA.toFixed(3), unit: 'kN·m', delay: 2 });
  }
  if (beamType === 'fixedFixed') {
    items.push({ label: 'Mô men ngàm MB', value: reactions.MB.toFixed(3), unit: 'kN·m', delay: 3 });
  }
  items.push({ label: 'Lực cắt Vmax', value: Vmax.toFixed(3), unit: 'kN', delay: 4 });
  items.push({ label: 'Mô men Mmax', value: Mmax.toFixed(3), unit: 'kN·m', delay: 5 });
  items.push({ label: 'Vị trí Mmax', value: xMmax.toFixed(3), unit: 'm', delay: 6 });
  items.push({ label: 'Độ võng max |y|', value: ymaxMM.toFixed(3), unit: 'mm', delay: 7 });
  items.push({ label: 'L/y (điều kiện võng)', value: ymaxMM > 0 ? (L * 1000 / ymaxMM).toFixed(0) : '∞', unit: '', delay: 8 });

  grid.innerHTML = items.map((it, i) => `
    <div class="result-item" style="animation-delay:${it.delay * 0.06}s">
      <div class="result-label">${it.label}</div>
      <div class="result-value">${it.value}</div>
      <div class="result-unit">${it.unit}</div>
    </div>
  `).join('');
}

// ── Stress Check ──────────────────────────────────────────────────
function renderStress(sigma_max, E_MPa, sectionType) {
  // Allowable stresses (simplified, reference values)
  const allowable = {
    steel:    250,
    concrete: 15,
    wood:     10,
  };
  const matSel = document.getElementById('materialType').value;
  const fa = allowable[matSel] || 250;
  const ratio = sigma_max / fa;
  const ratioStr = (ratio * 100).toFixed(1) + '%';
  let stressClass, stressText;
  if (ratio <= 0.7) { stressClass = 'stress-ok'; stressText = '✓ An toàn'; }
  else if (ratio <= 1.0) { stressClass = 'stress-warn'; stressText = '⚠ Gần giới hạn'; }
  else { stressClass = 'stress-fail'; stressText = '✗ Vượt giới hạn'; }

  const barWidth = Math.min(ratio * 100, 100);
  const barColor = ratio <= 0.7 ? '#34d399' : ratio <= 1.0 ? '#fb923c' : '#f87171';

  document.getElementById('stress-content').innerHTML = `
    <div class="stress-item">
      <div class="stress-item-label">Ứng suất uốn lớn nhất</div>
      <div class="stress-item-value ${stressClass}">${sigma_max.toFixed(2)} MPa</div>
    </div>
    <div class="stress-item">
      <div class="stress-item-label">Ứng suất cho phép [σ]</div>
      <div class="stress-item-value">${fa} MPa</div>
    </div>
    <div class="stress-item">
      <div class="stress-item-label">Tỷ lệ sử dụng</div>
      <div class="stress-item-value ${stressClass}">${ratioStr}  ${stressText}</div>
      <div class="stress-bar-wrap">
        <div class="stress-bar" style="width:${barWidth}%; background:${barColor}"></div>
      </div>
    </div>
    <div class="stress-item">
      <div class="stress-item-label">Modulus E</div>
      <div class="stress-item-value">${(+document.getElementById('modulus').value).toLocaleString()} MPa</div>
    </div>
  `;
}

// ── Window resize: redraw ─────────────────────────────────────────
window.addEventListener('resize', () => {
  drawInitialBeam();
});
