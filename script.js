"use strict";
/* ═══════════════════════════════════════════════════════════
   SINGULARITY: ASCENSION — script.js
   Architecture: Modular JS, DAG + DP simulation frontend
   Sections:
     1. GRAPH DATA
     2. STATE
     3. BACKEND MOCK API
     4. LOADING SCREEN
     5. GRAPH RENDERER (SVG)
     6. RESOURCE ENGINE
     7. UNLOCK LOGIC
     8. INFO PANEL
     9. OPTIMAL MODE
    10. LOG SYSTEM
    11. PARTICLE FX
    12. INITIALIZATION
═══════════════════════════════════════════════════════════ */
 
 
/* ═══════════════════════════════════════════════════════════
   1. GRAPH DATA — DAG definition
   Each node: { id, name, cost, production, deps, icon, desc }
   Positions are in a normalized 0–1 coordinate space,
   scaled to the SVG at render time.
═══════════════════════════════════════════════════════════ */
const GRAPH_DATA = {
  nodes: [
    {
      id: 'A',
      name: 'Genesis Core',
      cost: 0,
      production: 1.0,
      deps: [],
      icon: '◈',
      desc: 'The primordial seed of consciousness. Origin point of all entropy streams.',
      nx: 0.5,  // normalized x (0–1)
      ny: 0.1,  // normalized y (0–1)
    },
    {
      id: 'B',
      name: 'Neural Lattice',
      cost: 15,
      production: 2.5,
      deps: ['A'],
      icon: '⬡',
      desc: 'A self-organizing lattice of synthetic synapses. Doubles entropy throughput.',
      nx: 0.25,
      ny: 0.35,
    },
    {
      id: 'C',
      name: 'Void Resonator',
      cost: 20,
      production: 3.0,
      deps: ['A'],
      icon: '◉',
      desc: 'Taps resonance frequencies from surrounding void space to amplify entropy yield.',
      nx: 0.75,
      ny: 0.35,
    },
    {
      id: 'D',
      name: 'Quantum Nexus',
      cost: 50,
      production: 6.0,
      deps: ['B', 'C'],
      icon: '✦',
      desc: 'A convergence point of multiple entropy streams. Requires Neural Lattice and Void Resonator to be active.',
      nx: 0.5,
      ny: 0.57,
    },
    {
      id: 'E',
      name: 'Dark Matter Engine',
      cost: 35,
      production: 4.5,
      deps: ['B'],
      icon: '⬟',
      desc: 'Harnesses dark matter fluctuations, feeding directly from Neural Lattice output.',
      nx: 0.12,
      ny: 0.62,
    },
    {
      id: 'F',
      name: 'Entropy Cascade',
      cost: 80,
      production: 10.0,
      deps: ['D', 'E'],
      icon: '❋',
      desc: 'Triggers a runaway cascade reaction. An exponential entropy surge powered by the Nexus and Dark Matter Engine.',
      nx: 0.32,
      ny: 0.80,
    },
    {
      id: 'G',
      name: 'Singularity',
      cost: 150,
      production: 25.0,
      deps: ['F', 'D'],
      icon: '★',
      desc: 'The terminal state. All streams converge here. The Ascension is complete.',
      nx: 0.5,
      ny: 0.96,
    },
  ],
  edges: [
    { from: 'A', to: 'B' },
    { from: 'A', to: 'C' },
    { from: 'B', to: 'D' },
    { from: 'C', to: 'D' },
    { from: 'B', to: 'E' },
    { from: 'D', to: 'F' },
    { from: 'E', to: 'F' },
    { from: 'F', to: 'G' },
    { from: 'D', to: 'G' },
  ],
};
 
 
/* ═══════════════════════════════════════════════════════════
   2. STATE
═══════════════════════════════════════════════════════════ */
const STATE = {
  mode: 'manual',          // 'manual' | 'optimal'
  entropy: 0,
  entropyMax: 500,         // cap for progress bar display
  production: 0,
  unlocked: new Set(['A']),// genesis node starts unlocked
  selected: null,          // currently selected node id
  startTime: null,
  elapsed: 0,
  tickRate: 1000,          // ms per tick (1 = realtime)
  speedMultiplier: 1,
  optimalPath: [],
  optimalSimRunning: false,
  optSimStep: 0,
  optSimTimer: null,
};
 
 
/* ═══════════════════════════════════════════════════════════
   3. BACKEND MOCK API
   Structured so real C/C++ backend endpoints can be swapped in.
   Each function returns a Promise to simulate async calls.
═══════════════════════════════════════════════════════════ */
const BackendAPI = {

  async validateDependencies(nodeId, unlockedSet) {
    try {
      const resp = await fetch('/api/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nodeId, unlocked: Array.from(unlockedSet) })
      });
      return await resp.json();
    } catch (err) {
      console.error(err);
      return { valid: false, reason: 'Server validation error' };
    }
  },

  async getOptimalPath() {
    try {
      const resp = await fetch('/api/optimal-path');
      const data = await resp.json();
      if (data.totalTime === -1) {
        data.totalTime = Infinity;
      }
      return data;
    } catch (err) {
      console.error(err);
      return { path: [], timeline: [], totalTime: Infinity };
    }
  },

  async unlockNode(nodeId, currentEntropy) {
    try {
      const resp = await fetch('/api/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nodeId, currentEntropy })
      });
      return await resp.json();
    } catch (err) {
      console.error(err);
      return { success: false, reason: 'Server unlock error' };
    }
  },
};
 
/* ═══════════════════════════════════════════════════════════
   HELPERS
═══════════════════════════════════════════════════════════ */
function getNodeById(id) {
  return GRAPH_DATA.nodes.find(n => n.id === id);
}
 
function getNodeState(id) {
  if (STATE.unlocked.has(id)) return 'unlocked';
  const node = getNodeById(id);
  const allDepsMet = node.deps.every(d => STATE.unlocked.has(d));
  return allDepsMet ? 'available' : 'locked';
}
 
function isOnOptimalPath(id) {
  return STATE.optimalPath.includes(id);
}
 
function formatTime(seconds) {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = Math.floor(seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}
 
 
/* ═══════════════════════════════════════════════════════════
   4. LOADING SCREEN
═══════════════════════════════════════════════════════════ */
(function initLoading() {
  const bar     = document.getElementById('loading-bar');
  const pct     = document.getElementById('loading-percent');
  const status  = document.getElementById('loading-status');
  const screen  = document.getElementById('loading-screen');
  const app     = document.getElementById('app');
 
  const steps = [
    'Initializing entropy matrix...',
    'Calibrating DAG topology...',
    'Loading node manifests...',
    'Bootstrapping resource engine...',
    'Compiling optimal path algorithm...',
    'Rendering graph visualization...',
    'Ascension ready.',
  ];
 
  // Spawn loading particles
  const container = document.getElementById('loading-particles');
  for (let i = 0; i < 30; i++) {
    const p = document.createElement('div');
    p.style.cssText = `
      position:absolute;
      width:${Math.random()*3+1}px;
      height:${Math.random()*3+1}px;
      background:${Math.random() > 0.5 ? '#00e5ff' : '#b44bff'};
      border-radius:50%;
      left:${Math.random()*100}%;
      top:${Math.random()*100}%;
      opacity:${Math.random()*0.6+0.1};
      animation:corePulse ${(Math.random()*3+2).toFixed(1)}s ease-in-out ${(Math.random()*2).toFixed(1)}s infinite alternate;
    `;
    container.appendChild(p);
  }
 
  let progress = 0;
  let stepIdx  = 0;
 
  const interval = setInterval(() => {
    progress += Math.random() * 18 + 6;
    if (progress > 100) progress = 100;
 
    bar.style.width = progress + '%';
    pct.textContent = Math.floor(progress) + '%';
 
    const si = Math.floor((progress / 100) * steps.length);
    if (si !== stepIdx && si < steps.length) {
      stepIdx = si;
      status.textContent = steps[stepIdx];
    }
 
    if (progress >= 100) {
      clearInterval(interval);
      status.textContent = steps[steps.length - 1];
      setTimeout(() => {
        screen.style.transition = 'opacity 0.7s ease, transform 0.7s ease';
        screen.style.opacity = '0';
        screen.style.transform = 'scale(1.04)';
        setTimeout(() => {
          screen.style.display = 'none';
          app.classList.remove('hidden');
          initApp();
        }, 700);
      }, 400);
    }
  }, 120);
})();
 
 
/* ═══════════════════════════════════════════════════════════
   5. GRAPH RENDERER (SVG)
═══════════════════════════════════════════════════════════ */
const GraphRenderer = {
  svg: null,
  edgesLayer: null,
  nodesLayer: null,
  svgW: 0,
  svgH: 0,
  MARGIN: 60,
  NODE_R: 36,
 
  init() {
    this.svg        = document.getElementById('graph-svg');
    this.edgesLayer = document.getElementById('edges-layer');
    this.nodesLayer = document.getElementById('nodes-layer');
    this.measure();
    window.addEventListener('resize', () => { this.measure(); this.render(); });
    this.render();
  },
 
  measure() {
    const rect = this.svg.getBoundingClientRect();
    this.svgW  = rect.width;
    this.svgH  = rect.height;
    this.svg.setAttribute('viewBox', `0 0 ${this.svgW} ${this.svgH}`);
  },
 
  /** Convert normalized (0–1) position to SVG pixel coords */
  toSVGCoords(nx, ny) {
    const x = this.MARGIN + nx * (this.svgW - 2 * this.MARGIN);
    const y = this.MARGIN + ny * (this.svgH - 2 * this.MARGIN);
    return { x, y };
  },
 
  render() {
    this.edgesLayer.innerHTML = '';
    this.nodesLayer.innerHTML = '';
    this.renderEdges();
    this.renderNodes();
  },
 
  renderEdges() {
    GRAPH_DATA.edges.forEach(edge => {
      const fromNode = getNodeById(edge.from);
      const toNode   = getNodeById(edge.to);
      const p1 = this.toSVGCoords(fromNode.nx, fromNode.ny);
      const p2 = this.toSVGCoords(toNode.nx,   toNode.ny);
 
      // Determine edge style
      const fromUnlocked = STATE.unlocked.has(edge.from);
      const toUnlocked   = STATE.unlocked.has(edge.to);
      const onOptimal    = STATE.mode === 'optimal'
        && STATE.optimalPath.includes(edge.from)
        && STATE.optimalPath.includes(edge.to)
        && STATE.optimalPath.indexOf(edge.to) === STATE.optimalPath.indexOf(edge.from) + 1;
 
      // Compute a gentle cubic bezier control points
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.sqrt(dx*dx + dy*dy);
      const curve = len * 0.18;
      const nx_ = -dy / len;
      const ny_ = dx / len;
 
      const cx = mx + nx_ * curve;
      const cy = my + ny_ * curve;
 
      const d = `M ${p1.x} ${p1.y} Q ${cx} ${cy} ${p2.x} ${p2.y}`;
 
      // Shadow / glow edge
      if (onOptimal) {
        const glow = this.makeSVG('path', {
          d,
          fill: 'none',
          stroke: '#ffc93c',
          'stroke-width': 3,
          opacity: 0.35,
          filter: 'url(#glow-gold)',
          'stroke-dasharray': '8 4',
          style: 'animation: dashFlow 0.5s linear infinite',
        });
        this.edgesLayer.appendChild(glow);
      }
 
      // Main edge line
      const color = onOptimal ? '#ffc93c'
                  : (fromUnlocked && toUnlocked) ? '#00e5ff'
                  : fromUnlocked ? 'rgba(0,229,255,0.35)'
                  : 'rgba(100,120,180,0.15)';
 
      const strokeW = onOptimal ? 2.5 : (fromUnlocked ? 1.5 : 1);
      const marker  = onOptimal ? 'url(#arrowhead-optimal)' : 'url(#arrowhead)';
 
      const line = this.makeSVG('path', {
        d,
        fill: 'none',
        stroke: color,
        'stroke-width': strokeW,
        'marker-end': marker,
        opacity: onOptimal ? 1 : (fromUnlocked ? 0.7 : 0.25),
      });
 
      this.edgesLayer.appendChild(line);
    });
  },
 
  renderNodes() {
    GRAPH_DATA.nodes.forEach(node => {
      const { x, y } = this.toSVGCoords(node.nx, node.ny);
      const state     = getNodeState(node.id);
      const selected  = STATE.selected === node.id;
      const onOptimal = STATE.mode === 'optimal' && isOnOptimalPath(node.id);
 
      const g = this.makeSVG('g', {
        class: 'node-group',
        transform: `translate(${x},${y})`,
        'data-id': node.id,
      });
      g.style.cursor = 'pointer';
      g.addEventListener('click', () => selectNode(node.id));
 
      // ── Outer glow ring (only for non-locked)
      if (state !== 'locked') {
        const glowColor = onOptimal ? '#ffc93c'
                        : state === 'unlocked' ? '#39ff85'
                        : '#00e5ff';
        const glowRing = this.makeSVG('circle', {
          r: this.NODE_R + 8,
          fill: 'none',
          stroke: glowColor,
          'stroke-width': 1,
          opacity: 0.2,
        });
        // Pulse animation for available nodes
        if (state === 'available') {
          glowRing.style.animation = 'unlockPulse 2s ease-in-out infinite';
        }
        g.appendChild(glowRing);
      }
 
      // ── Selection ring
      if (selected) {
        const selRing = this.makeSVG('circle', {
          r: this.NODE_R + 4,
          fill: 'none',
          stroke: onOptimal ? '#ffc93c' : '#00e5ff',
          'stroke-width': 1.5,
          'stroke-dasharray': '4 3',
          opacity: 0.8,
        });
        selRing.style.animation = 'spin 8s linear infinite';
        selRing.style.transformOrigin = '0 0';
        g.appendChild(selRing);
      }
 
      // ── Main circle
      const gradId = onOptimal ? 'node-optimal-grad'
                   : state === 'unlocked' ? 'node-unlocked-grad'
                   : state === 'available' ? 'node-available-grad'
                   : 'node-locked-grad';
      const strokeColor = onOptimal ? '#ffc93c'
                        : state === 'unlocked' ? '#39ff85'
                        : state === 'available' ? '#00e5ff'
                        : '#1e1e40';
      const strokeW = selected ? 2 : 1.5;
      const filterId = onOptimal ? 'url(#glow-gold)'
                     : state === 'unlocked' ? 'url(#glow-green)'
                     : state === 'available' ? 'url(#glow-blue)'
                     : '';
 
      const circle = this.makeSVG('circle', {
        r: this.NODE_R,
        fill: `url(#${gradId})`,
        stroke: strokeColor,
        'stroke-width': strokeW,
        opacity: state === 'locked' ? 0.5 : 1,
      });
      if (filterId) circle.setAttribute('filter', filterId);
      g.appendChild(circle);
 
      // ── Icon
      const icon = this.makeSVG('text', {
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
        y: -6,
        'font-size': '16',
        fill: onOptimal ? '#ffc93c'
              : state === 'unlocked' ? '#39ff85'
              : state === 'available' ? '#00e5ff'
              : '#3a3a60',
        opacity: state === 'locked' ? 0.5 : 1,
      });
      icon.textContent = node.icon;
      g.appendChild(icon);
 
      // ── Node ID label
      const idLabel = this.makeSVG('text', {
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
        y: 8,
        'font-size': '9',
        'font-family': 'Share Tech Mono, monospace',
        fill: state === 'locked' ? '#3a3a60' : 'rgba(200,220,255,0.6)',
        'letter-spacing': '0.05em',
      });
      idLabel.textContent = `[${node.id}]`;
      g.appendChild(idLabel);
 
      // ── Cost / production badge (bottom of circle)
      const badge = this.makeSVG('text', {
        'text-anchor': 'middle',
        y: this.NODE_R + 14,
        'font-size': '8',
        'font-family': 'Share Tech Mono, monospace',
        fill: 'rgba(150,170,210,0.55)',
      });
      badge.textContent = state === 'unlocked'
        ? `+${node.production}Ψ/s`
        : `${node.cost}Ψ`;
      g.appendChild(badge);
 
      // ── Node name label
      const nameLabel = this.makeSVG('text', {
        'text-anchor': 'middle',
        y: -(this.NODE_R + 12),
        'font-size': '9',
        'font-family': 'Orbitron, sans-serif',
        'font-weight': '600',
        fill: state === 'locked' ? 'rgba(100,110,160,0.5)'
              : onOptimal ? '#ffc93c'
              : state === 'unlocked' ? '#39ff85'
              : '#00e5ff',
        'letter-spacing': '0.1em',
      });
      nameLabel.textContent = node.name.toUpperCase();
      g.appendChild(nameLabel);
 
      this.nodesLayer.appendChild(g);
    });
  },
 
  makeSVG(tag, attrs = {}) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    return el;
  },
};
 
 
/* ═══════════════════════════════════════════════════════════
   6. RESOURCE ENGINE
═══════════════════════════════════════════════════════════ */
const ResourceEngine = {
  interval: null,
 
  start() {
    this.stop();
    this.interval = setInterval(() => this.tick(), STATE.tickRate / STATE.speedMultiplier);
    STATE.startTime = STATE.startTime || Date.now();
  },
 
  stop() {
    if (this.interval) { clearInterval(this.interval); this.interval = null; }
  },
 
  tick() {
    // Calculate production from all unlocked nodes
    let prod = 0;
    STATE.unlocked.forEach(id => {
      const node = getNodeById(id);
      if (node) prod += node.production;
    });
    STATE.production = prod;
 
    // Accumulate entropy (per second * tickRate)
    const delta = prod * (STATE.tickRate / 1000) / STATE.speedMultiplier;
    STATE.entropy += delta;
 
    // Time
    if (STATE.startTime) {
      STATE.elapsed = (Date.now() - STATE.startTime) / 1000;
    }
 
    this.updateUI();
  },
 
  updateUI() {
    const entropyEl  = document.getElementById('entropy-display');
    const prodEl     = document.getElementById('production-display');
    const nodesEl    = document.getElementById('nodes-display');
    const timeEl     = document.getElementById('time-display');
    const barEl      = document.getElementById('entropy-bar');
 
    entropyEl.textContent  = STATE.entropy.toFixed(1);
    prodEl.textContent     = STATE.production.toFixed(2);
    nodesEl.textContent    = STATE.unlocked.size;
    timeEl.textContent     = formatTime(STATE.elapsed);
    barEl.style.width      = Math.min(100, (STATE.entropy / STATE.entropyMax) * 100) + '%';
 
    // Update info panel cost affordability live
    if (STATE.selected) updateInfoPanelLive();
  },
};
 
 
/* ═══════════════════════════════════════════════════════════
   7. UNLOCK LOGIC
═══════════════════════════════════════════════════════════ */
async function attemptUnlock() {
  const id = STATE.selected;
  if (!id) return;
 
  const node = getNodeById(id);
  if (STATE.unlocked.has(id)) { log('warn', `${node.name} is already unlocked.`); return; }
 
  // Step 1: Validate dependencies
  const depResult = await BackendAPI.validateDependencies(id, STATE.unlocked);
  if (!depResult.valid) {
    showWarning(`Dependencies not met: ${depResult.reason}`);
    log('error', `Cannot unlock ${node.name} — ${depResult.reason}`);
    return;
  }
 
  // Step 2: Attempt unlock (checks entropy)
  const result = await BackendAPI.unlockNode(id, STATE.entropy);
  if (!result.success) {
    showWarning(result.reason);
    log('error', `Cannot unlock ${node.name} — ${result.reason}`);
    return;
  }
 
  // Step 3: Apply state changes
  STATE.entropy  = result.newEntropy;
  STATE.unlocked.add(id);
 
  log('success', `Unlocked [${id}] ${node.name} — gained +${node.production}Ψ/s production.`);
 
  // Step 4: Visual feedback
  triggerUnlockParticles(node);
  GraphRenderer.render();
  selectNode(id);  // re-render panel
  hideWarning();
 
  // Check win condition
  if (STATE.unlocked.has('G')) {
    setTimeout(() => {
      log('system', '★ SINGULARITY ACHIEVED — Ascension Protocol Complete ★');
      triggerWinEffect();
    }, 300);
  }
}
 
 
/* ═══════════════════════════════════════════════════════════
   8. INFO PANEL
═══════════════════════════════════════════════════════════ */
function selectNode(id) {
  STATE.selected = id;
  const node = getNodeById(id);
  if (!node) return;
 
  const state = getNodeState(id);
 
  document.getElementById('panel-empty').classList.add('hidden');
  document.getElementById('panel-detail').classList.remove('hidden');
 
  // Header
  document.getElementById('pd-icon').textContent = node.icon;
  document.getElementById('pd-name').textContent  = node.name;
 
  const stateEl = document.getElementById('pd-state');
  stateEl.textContent = state.toUpperCase();
  stateEl.className   = `pd-node-state ${state}`;
 
  // Stats
  document.getElementById('pd-cost').textContent = node.cost;
  document.getElementById('pd-prod').textContent = node.production;
  document.getElementById('pd-desc').textContent = node.desc;
 
  // Dependencies
  const depsEl = document.getElementById('pd-deps');
  depsEl.innerHTML = '';
  if (node.deps.length === 0) {
    const tag = document.createElement('span');
    tag.className = 'dep-tag none';
    tag.textContent = 'None (Origin)';
    depsEl.appendChild(tag);
  } else {
    node.deps.forEach(depId => {
      const tag = document.createElement('span');
      const met = STATE.unlocked.has(depId);
      tag.className   = `dep-tag ${met ? 'met' : 'unmet'}`;
      tag.textContent = `[${depId}] ${getNodeById(depId).name}`;
      depsEl.appendChild(tag);
    });
  }
 
  // Dependents (nodes that depend on this one)
  const depentsEl = document.getElementById('pd-dependents');
  depentsEl.innerHTML = '';
  const dependents = GRAPH_DATA.nodes.filter(n => n.deps.includes(id));
  if (dependents.length === 0) {
    const tag = document.createElement('span');
    tag.className   = 'dep-tag none';
    tag.textContent = 'None (Terminal)';
    depentsEl.appendChild(tag);
  } else {
    dependents.forEach(n => {
      const tag = document.createElement('span');
      tag.className   = 'dep-tag';
      tag.textContent = `[${n.id}] ${n.name}`;
      depentsEl.appendChild(tag);
    });
  }
 
  updateInfoPanelLive();
  hideWarning();
 
  // Re-render graph to show selection ring
  GraphRenderer.render();
}
 
function updateInfoPanelLive() {
  if (!STATE.selected) return;
  const id   = STATE.selected;
  const node = getNodeById(id);
  const state= getNodeState(id);
  const btn  = document.getElementById('unlock-btn');
  const btnText = btn.querySelector('.unlock-btn-text');
 
  if (STATE.mode === 'optimal') {
    btn.disabled = true;
    btnText.textContent = 'OPTIMAL MODE ACTIVE';
    return;
  }
 
  if (state === 'unlocked') {
    btn.disabled = true;
    btnText.textContent = 'ALREADY UNLOCKED';
    return;
  }
  if (state === 'locked') {
    btn.disabled = true;
    btnText.textContent = 'DEPENDENCIES UNMET';
    return;
  }
  // Available
  const canAfford = STATE.entropy >= node.cost;
  btn.disabled    = !canAfford;
  btnText.textContent = canAfford
    ? `UNLOCK (${node.cost}Ψ)`
    : `NEED ${(node.cost - STATE.entropy).toFixed(1)}Ψ MORE`;
}
 
function showWarning(msg) {
  const el = document.getElementById('pd-warning');
  el.textContent = '⚠ ' + msg;
  el.classList.remove('hidden');
}
function hideWarning() {
  document.getElementById('pd-warning').classList.add('hidden');
}
 
 
/* ═══════════════════════════════════════════════════════════
   9. OPTIMAL MODE
═══════════════════════════════════════════════════════════ */
function switchMode(mode) {
  STATE.mode = mode;
 
  // Update toggle UI
  document.getElementById('btn-manual').classList.toggle('active', mode === 'manual');
  document.getElementById('btn-optimal').classList.toggle('active', mode === 'optimal');
  document.getElementById('mode-slider').classList.toggle('optimal', mode === 'optimal');
 
  const overlay = document.getElementById('optimal-overlay');
  if (mode === 'optimal') {
    overlay.classList.remove('hidden');
    log('system', 'OPTIMAL MODE — computing best path...');
    computeOptimalPath();
  } else {
    overlay.classList.remove('hidden');
    overlay.classList.add('hidden');
    STATE.optimalPath = [];
    STATE.optimalSimRunning = false;
    if (STATE.optSimTimer) { clearInterval(STATE.optSimTimer); STATE.optSimTimer = null; }
    log('info', 'Switched to MANUAL mode.');
    GraphRenderer.render();
  }
 
  // Update panel if something selected
  if (STATE.selected) updateInfoPanelLive();
}
 
async function computeOptimalPath() {
  const result = await BackendAPI.getOptimalPath();
  STATE.optimalPath = result.path;
 
  document.getElementById('opt-time-display').textContent =
    result.totalTime === Infinity
      ? '∞ (need more production)'
      : `~${result.totalTime.toFixed(1)}s`;
 
  log('system', `Optimal path: ${result.path.join(' → ')}`);
  result.timeline.forEach(step => {
    log('info', `  [${step.id}] wait ${step.waitTime.toFixed(1)}s — cumulative ${step.cumulativeTime.toFixed(1)}s`);
  });
 
  GraphRenderer.render();
}
 
async function runOptimalSimulation() {
  if (STATE.optimalSimRunning) return;
 
  // Reset for simulation
  STATE.unlocked = new Set(['A']);
  STATE.entropy  = 0;
  STATE.production = getNodeById('A').production;
  STATE.optSimStep = 0;
  STATE.optimalSimRunning = true;
  document.getElementById('opt-run-btn').textContent = '⟳ SIMULATING...';
  document.getElementById('opt-run-btn').disabled = true;
 
  log('system', '▶ Running optimal path simulation...');
  GraphRenderer.render();
 
  const path = STATE.optimalPath;
  const processNext = async () => {
    if (STATE.optSimStep >= path.length) {
      STATE.optimalSimRunning = false;
      document.getElementById('opt-run-btn').textContent = '✓ COMPLETE';
      log('system', '★ Optimal simulation complete!');
      return;
    }
 
    const id   = path[STATE.optSimStep];
    const node = getNodeById(id);
 
    if (STATE.unlocked.has(id)) {
      STATE.optSimStep++;
      setTimeout(processNext, 200);
      return;
    }
 
    // Wait until we can afford it (simulate time passing)
    const waitForEntropy = () => {
      if (STATE.entropy >= node.cost) {
        // Unlock it
        BackendAPI.validateDependencies(id, STATE.unlocked).then(depResult => {
          if (depResult.valid) {
            STATE.entropy -= node.cost;
            STATE.unlocked.add(id);
            log('success', `[Optimal] Unlocked ${node.name}`);
            triggerUnlockParticles(node);
            GraphRenderer.render();
            STATE.optSimStep++;
            setTimeout(processNext, 800);
          } else {
            // Wait for deps
            setTimeout(waitForEntropy, 500);
          }
        });
      } else {
        setTimeout(waitForEntropy, 300);
      }
    };
    waitForEntropy();
  };
 
  processNext();
}
 
 
/* ═══════════════════════════════════════════════════════════
   10. LOG SYSTEM
═══════════════════════════════════════════════════════════ */
function log(type, message) {
  const container = document.getElementById('log-entries');
  const entry = document.createElement('div');
  entry.className = `log-entry ${type}`;
 
  const timeSpan = document.createElement('span');
  timeSpan.className   = 'log-time';
  timeSpan.textContent = `[${formatTime(STATE.elapsed)}]`;
 
  const textSpan = document.createElement('span');
  textSpan.className   = 'log-text';
  textSpan.textContent = message;
 
  entry.appendChild(timeSpan);
  entry.appendChild(textSpan);
  container.appendChild(entry);
  container.scrollTop = container.scrollHeight;
 
  // Cap log entries
  while (container.children.length > 80) {
    container.removeChild(container.firstChild);
  }
}
 
function clearLog() {
  document.getElementById('log-entries').innerHTML = '';
}
 
 
/* ═══════════════════════════════════════════════════════════
   11. PARTICLE FX
═══════════════════════════════════════════════════════════ */
const ParticleFX = {
  canvas: null,
  ctx:    null,
  particles: [],
  rafId:  null,
 
  init() {
    this.canvas = document.getElementById('particle-canvas');
    this.ctx    = this.canvas.getContext('2d');
    this.resize();
    window.addEventListener('resize', () => this.resize());
  },
 
  resize() {
    this.canvas.width  = window.innerWidth;
    this.canvas.height = window.innerHeight;
  },
 
  burst(x, y, color = '#00e5ff', count = 30) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.random() * Math.PI * 2);
      const speed = Math.random() * 6 + 2;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1.0,
        decay: Math.random() * 0.025 + 0.015,
        size: Math.random() * 4 + 1,
        color,
      });
    }
    if (!this.rafId) this.loop();
  },
 
  loop() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.particles = this.particles.filter(p => p.life > 0);
    this.particles.forEach(p => {
      p.x   += p.vx;
      p.y   += p.vy;
      p.vy  += 0.15; // gravity
      p.life -= p.decay;
      p.vx  *= 0.97;
      this.ctx.globalAlpha = p.life;
      this.ctx.fillStyle   = p.color;
      this.ctx.shadowBlur  = 8;
      this.ctx.shadowColor = p.color;
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      this.ctx.fill();
    });
    this.ctx.globalAlpha = 1;
    this.ctx.shadowBlur  = 0;
    if (this.particles.length > 0) {
      this.rafId = requestAnimationFrame(() => this.loop());
    } else {
      this.rafId = null;
    }
  },
};
 
function triggerUnlockParticles(node) {
  // Find node's SVG position and convert to screen coords
  const svgEl = document.getElementById('graph-svg');
  const rect   = svgEl.getBoundingClientRect();
  const { x: nx, y: ny } = GraphRenderer.toSVGCoords(node.nx, node.ny);
  const scaleX = rect.width  / GraphRenderer.svgW;
  const scaleY = rect.height / GraphRenderer.svgH;
  const screenX = rect.left + nx * scaleX;
  const screenY = rect.top  + ny * scaleY;
 
  const colors = ['#00e5ff', '#39ff85', '#b44bff', '#ffffff'];
  const color  = colors[Math.floor(Math.random() * colors.length)];
  ParticleFX.burst(screenX, screenY, color, 40);
}
 
function triggerWinEffect() {
  const cx = window.innerWidth  / 2;
  const cy = window.innerHeight / 2;
  const colors = ['#00e5ff', '#39ff85', '#b44bff', '#ffc93c', '#ffffff'];
  for (let i = 0; i < 5; i++) {
    setTimeout(() => {
      ParticleFX.burst(cx + (Math.random()-0.5)*200, cy + (Math.random()-0.5)*200,
        colors[i % colors.length], 60);
    }, i * 200);
  }
}
 
 
/* ═══════════════════════════════════════════════════════════
   CONTROLS
═══════════════════════════════════════════════════════════ */
function resetSimulation() {
  // Stop everything
  ResourceEngine.stop();
  if (STATE.optSimTimer) { clearInterval(STATE.optSimTimer); STATE.optSimTimer = null; }
 
  // Reset state
  STATE.entropy  = 0;
  STATE.production = 0;
  STATE.unlocked = new Set(['A']);
  STATE.selected = null;
  STATE.elapsed  = 0;
  STATE.startTime = null;
  STATE.optimalPath = [];
  STATE.optimalSimRunning = false;
  STATE.speedMultiplier = 1;
  STATE.mode = 'manual';
 
  // Reset UI
  document.getElementById('panel-empty').classList.remove('hidden');
  document.getElementById('panel-detail').classList.add('hidden');
  document.getElementById('btn-manual').classList.add('active');
  document.getElementById('btn-optimal').classList.remove('active');
  document.getElementById('mode-slider').classList.remove('optimal');
  document.getElementById('optimal-overlay').classList.add('hidden');
  document.getElementById('opt-run-btn').textContent = '▶ RUN SIMULATION';
  document.getElementById('opt-run-btn').disabled = false;
  document.getElementById('speed-btn').textContent = '▶ 1×';
  clearLog();
 
  GraphRenderer.render();
  ResourceEngine.start();
  STATE.startTime = Date.now();
  log('system', 'Simulation reset. Entropy matrix re-initialized.');
}
 
function toggleSpeed() {
  const speeds = [1, 2, 5, 10];
  const idx = speeds.indexOf(STATE.speedMultiplier);
  STATE.speedMultiplier = speeds[(idx + 1) % speeds.length];
  document.getElementById('speed-btn').textContent = `▶ ${STATE.speedMultiplier}×`;
  // Restart engine with new speed
  ResourceEngine.start();
  log('info', `Speed set to ${STATE.speedMultiplier}×`);
}
 
 
/* ═══════════════════════════════════════════════════════════
   12. INITIALIZATION
═══════════════════════════════════════════════════════════ */
function initApp() {
  // Initialize subsystems
  ParticleFX.init();
  GraphRenderer.init();
 
  // State: genesis node starts unlocked and producing
  STATE.unlocked = new Set(['A']);
  STATE.startTime = Date.now();
 
  // Start resource engine
  ResourceEngine.start();
 
  // Initial log messages
  log('system', 'Singularity: Ascension — system online.');
  log('system', `DAG loaded: ${GRAPH_DATA.nodes.length} nodes, ${GRAPH_DATA.edges.length} edges.`);
  log('info',   'Genesis Core [A] active. Entropy accumulation begins.');
  log('info',   'Select a node to inspect. Unlock dependencies to progress.');
 
  // Initial render
  GraphRenderer.render();
  ResourceEngine.updateUI();
}