'use strict';
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const FONT = '"BIZ UDPGothic", "Yu Gothic UI", "Meiryo", system-ui, sans-serif';
  const MONO = '"Consolas", "BIZ UDGothic", monospace';
  const STORE_KEY = 'amongus-board-v1';

  const COLORS = [
    { id: 'red', name: 'レッド', hex: '#C51111' },
    { id: 'blue', name: 'ブルー', hex: '#132ED1' },
    { id: 'green', name: 'グリーン', hex: '#117F2D' },
    { id: 'pink', name: 'ピンク', hex: '#ED54BA' },
    { id: 'orange', name: 'オレンジ', hex: '#EF7D0D' },
    { id: 'yellow', name: 'イエロー', hex: '#F5F557' },
    { id: 'black', name: 'ブラック', hex: '#3F474E' },
    { id: 'white', name: 'ホワイト', hex: '#D6E0F0' },
    { id: 'purple', name: 'パープル', hex: '#6B2FBB' },
    { id: 'brown', name: 'ブラウン', hex: '#71491E' },
    { id: 'cyan', name: 'シアン', hex: '#38FEDC' },
    { id: 'lime', name: 'ライム', hex: '#50EF39' },
    { id: 'maroon', name: 'マルーン', hex: '#5F1D2E' },
    { id: 'rose', name: 'ローズ', hex: '#ECC0D3' },
    { id: 'banana', name: 'バナナ', hex: '#F0E7A8' },
    { id: 'gray', name: 'グレー', hex: '#758593' },
    { id: 'tan', name: 'タン', hex: '#918877' },
    { id: 'coral', name: 'コーラル', hex: '#D76464' },
  ];
  const COLOR = {};
  COLORS.forEach((c, i) => { COLOR[c.id] = Object.assign({ i }, c); });

  const VERDICT = ['？', '白', '灰', '黒'];
  const VERDICT_HINT = ['まだ分からない', '白（信じている）', '灰（どちらとも）', '黒（あやしい）'];
  const LIFE_LABEL = { alive: '生存', dead: '死亡', ejected: '追放' };
  const LIFE_NEXT = { alive: 'dead', dead: 'ejected', ejected: 'alive' };
  const LIFE_PREV = { alive: 'ejected', dead: 'alive', ejected: 'dead' };
  const STAMPS = {
    lightsOff: { label: '停電開始', badge: true },
    lightsOn: { label: '停電明け', badge: true },
    see: { label: '目撃', glyph: '！', bg: '#ff4757' },
    q: { label: '気になる', glyph: '？', bg: '#5b6b8c' },
  };
  const ORDER = { stamp: 1, text: 2, body: 3, crew: 4 };

  const pad2 = (n) => String(n).padStart(2, '0');
  const hms = (d) => pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  const r3 = (v) => Math.round(v * 1000) / 1000;
  function hexRgb(h) { const n = parseInt(String(h).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function lum(h) { const c = hexRgb(h); return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; }
  function shade(h, a) {
    const c = hexRgb(h).map((v) => Math.round(a < 0 ? v * (1 + a) : v + (255 - v) * a));
    return 'rgb(' + c.join(',') + ')';
  }
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  let toastTimer = 0;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
  }

  const KEEP_CHOICES = [10, 20, 30, 50, 100];
  const newGameId = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  function newRound() { return { items: [], meeting: null }; }
  function defaultState() {
    return {
      v: 1,
      players: [],
      buttonsPerPlayer: 1,
      tokenScale: 1, showNames: true, showLabels: true, showVents: true, showVentLinks: true,
      pen: { color: '#ffffff', width: 5, arrow: false },
      rounds: [newRound()],
      cur: 0,
      nextId: 1,
      gameId: newGameId(),
      keepGames: 30,
      showCams: false,
      mapMode: 'simple',
      mapDim: 0.8,
    };
  }
  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const s = Object.assign(defaultState(), JSON.parse(raw));
        if (!Array.isArray(s.rounds) || !s.rounds.length) s.rounds = [newRound()];
        if (!Array.isArray(s.players)) s.players = [];
        s.players = s.players.filter((p) => p && COLOR[p.color]);
        s.cur = Math.min(Math.max(0, s.cur | 0), s.rounds.length - 1);
        s.pen = Object.assign(defaultState().pen, s.pen || {});
        if (!KEEP_CHOICES.includes(s.keepGames)) s.keepGames = 30;
        if (!(s.mapDim >= 0.3 && s.mapDim <= 1)) s.mapDim = 0.8;
        return s;
      }
    } catch (e) { }
    return defaultState();
  }
  let state = load();
  let past = null;
  let saveTimer = 0;
  function save() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 250); }
  function saveNow() {
    clearTimeout(saveTimer);
    const s = past ? Object.assign({}, state, past.live) : state;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch (e) { toast('保存できませんでした（ブラウザの容量がいっぱいかもしれません）'); }
  }
  window.addEventListener('pagehide', saveNow);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });

  const nid = () => state.nextId++;
  const curRound = () => state.rounds[state.cur];
  const P = (color) => state.players.find((p) => p.color === color);
  const hexOf = (color) => (COLOR[color] ? COLOR[color].hex : '#999999');
  function pname(color) { const p = P(color); return (p && p.name) || (COLOR[color] ? COLOR[color].name : color); }
  function derivedUsed(color) {
    let n = 0;
    for (const r of state.rounds) if (r.meeting && r.meeting.kind === 'button' && r.meeting.caller === color) n++;
    return n;
  }
  function buttonsUsed(color) { const p = P(color); return Math.max(0, Math.min(state.buttonsPerPlayer, derivedUsed(color) + (p ? p.btnAdj | 0 : 0))); }
  function buttonsLeft(color) { return Math.max(0, state.buttonsPerPlayer - buttonsUsed(color)); }

  const undoStack = [];
  const redoStack = [];
  function snap() { return JSON.stringify({ players: state.players, rounds: state.rounds, cur: state.cur, bpp: state.buttonsPerPlayer, gameId: state.gameId }); }
  function commit(before, quiet) {
    if (past) { restore(before); renderUI(); requestDraw(); return; }
    if (before === snap()) { if (!quiet) renderUI(); return; }
    undoStack.push(before);
    if (undoStack.length > 80) undoStack.shift();
    redoStack.length = 0;
    save();
    if (quiet) updateUndo(); else renderUI();
    requestDraw();
  }
  function restore(s) {
    const o = JSON.parse(s);
    state.players = o.players;
    state.rounds = o.rounds;
    state.cur = Math.min(o.cur, o.rounds.length - 1);
    state.buttonsPerPlayer = o.bpp;
    state.gameId = o.gameId;
    selected = null;
  }
  function undo() {
    closeEditor(true);
    if (past || !undoStack.length) return;
    redoStack.push(snap());
    restore(undoStack.pop());
    save(); renderUI(); requestDraw();
  }
  function redo() {
    closeEditor(true);
    if (past || !redoStack.length) return;
    undoStack.push(snap());
    restore(redoStack.pop());
    save(); renderUI(); requestDraw();
  }

  let MAP = null;
  let U = 0.066;
  function polyPath(polys) {
    const path = new Path2D();
    for (const poly of polys || []) {
      if (!Array.isArray(poly) || poly.length < 3) continue;
      poly.forEach((pt, k) => (k ? path.lineTo(pt[0], pt[1]) : path.moveTo(pt[0], pt[1])));
      path.closePath();
    }
    return path;
  }

  const board = $('#board');
  const cv = $('#cv');
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  const view = { scale: 10, ox: 0, oy: 0, fitted: true };
  const toScreen = (v, x, y) => [v.ox + x * v.scale, v.oy - y * v.scale];
  const toWorld = (v, sx, sy) => [(sx - v.ox) / v.scale, (v.oy - sy) / v.scale];

  function fitScaleFor(w, h) {
    const b = MAP.bounds;
    return Math.min(w / (b.maxX - b.minX), h / (b.maxY - b.minY)) * 0.97;
  }
  function fitInto(v, w, h) {
    const b = MAP.bounds;
    v.scale = fitScaleFor(w, h);
    v.ox = w / 2 - ((b.minX + b.maxX) / 2) * v.scale;
    v.oy = h / 2 + ((b.minY + b.maxY) / 2) * v.scale;
  }
  function fitView() {
    if (!MAP || !W || !H) return;
    fitInto(view, W, H);
    view.fitted = true;
    requestDraw();
  }
  function clampScale(s) { const f = fitScaleFor(W, H); return Math.min(f * 8, Math.max(f * 0.5, s)); }
  function zoomAt(p, f) {
    if (!MAP) return;
    const w = toWorld(view, p.x, p.y);
    const s = clampScale(view.scale * f);
    view.scale = s;
    view.ox = p.x - w[0] * s;
    view.oy = p.y + w[1] * s;
    view.fitted = false;
    requestDraw();
  }
  function resize() {
    const r = board.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    const oldW = W, oldH = H;
    W = r.width; H = r.height; dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    if (view.fitted || !oldW) fitView();
    else { view.ox += (W - oldW) / 2; view.oy += (H - oldH) / 2; }
    requestDraw();
  }
  new ResizeObserver(resize).observe(board);

  let drawQueued = false;
  function requestDraw() {
    if (drawQueued) return;
    drawQueued = true;
    requestAnimationFrame(render);
  }

  function roundRect(g, x, y, w, h, rt, rb) {
    if (rb == null) rb = rt;
    rt = Math.max(0, Math.min(rt, w / 2, h / 2));
    rb = Math.max(0, Math.min(rb, w / 2, h / 2));
    g.beginPath();
    g.moveTo(x + rt, y);
    g.lineTo(x + w - rt, y);
    g.arcTo(x + w, y, x + w, y + rt, rt);
    g.lineTo(x + w, y + h - rb);
    g.arcTo(x + w, y + h, x + w - rb, y + h, rb);
    g.lineTo(x + rb, y + h);
    g.arcTo(x, y + h, x, y + h - rb, rb);
    g.lineTo(x, y + rt);
    g.arcTo(x, y, x + rt, y, rt);
    g.closePath();
  }
  let mapImg = null;
  const useImg = () => state.mapMode === 'image' && !!mapImg;
  function drawMapImage(g, v, o, dim) {
    const b = MAP.bounds;
    const kx = (b.maxX - b.minX) / o.rect.w * v.scale, ky = (b.maxY - b.minY) / o.rect.h * v.scale;
    const x = v.ox + b.minX * v.scale - o.rect.x * kx, y = v.oy - b.maxY * v.scale - o.rect.y * ky;
    const w = o.img.width * kx, h = o.img.height * ky;
    g.imageSmoothingQuality = 'high';
    g.drawImage(o.img, x, y, w, h);
    g.fillStyle = 'rgba(7, 11, 23, ' + (1 - dim) + ')';
    g.fillRect(x, y, w, h);
  }
  function drawCams(g, v, k) {
    const fs = Math.max(9, Math.min(20, 10.5 * k));
    for (const c of MAP.cams || []) {
      const [x, y] = toScreen(v, c.x - c.w / 2, c.y + c.h / 2);
      const w = c.w * v.scale, h = c.h * v.scale;
      g.fillStyle = 'rgba(255, 255, 255, 0.13)';
      g.fillRect(x, y, w, h);
      g.lineJoin = 'miter';
      g.strokeStyle = 'rgba(4, 8, 20, 0.8)';
      g.lineWidth = Math.max(3, 4 * k);
      g.strokeRect(x, y, w, h);
      g.strokeStyle = '#ffffff';
      g.lineWidth = Math.max(1.4, 2 * k);
      g.strokeRect(x, y, w, h);
      const s = fs * 0.95, ix = x + fs * 0.35, iy = y + fs * 0.35;
      g.fillStyle = '#ffffff';
      g.strokeStyle = 'rgba(4, 8, 20, 0.85)';
      g.lineWidth = Math.max(1.5, fs * 0.2);
      g.beginPath();
      g.rect(ix, iy, s * 0.95, s * 0.72);
      g.moveTo(ix + s * 1.02, iy + s * 0.36); g.lineTo(ix + s * 1.42, iy + s * 0.06); g.lineTo(ix + s * 1.42, iy + s * 0.66); g.closePath();
      g.stroke(); g.fill();
    }
  }
  function drawMap(g, v, k) {
    if (useImg()) drawMapImage(g, v, mapImg, state.mapDim);
    g.save();
    g.transform(v.scale, 0, 0, -v.scale, v.ox, v.oy);
    g.lineJoin = 'round';
    if (!useImg()) {
      g.fillStyle = '#16234a';
      g.fill(MAP.floorPath, 'evenodd');
      g.strokeStyle = 'rgba(150, 190, 255, 0.9)';
      g.lineWidth = 1.6 / v.scale;
      g.stroke(MAP.floorPath);
    }
    if (state.showVentLinks && state.showVents) {
      g.setLineDash([5 / v.scale, 5 / v.scale]);
      g.strokeStyle = 'rgba(110, 225, 175, 0.55)';
      g.lineWidth = 1.5 / v.scale;
      g.beginPath();
      const byId = {};
      for (const vt of MAP.vents) byId[vt.id] = vt;
      for (const a of MAP.vents) {
        for (const id of a.links || []) {
          const b = byId[id];
          if (!b || id < a.id) continue;
          g.moveTo(a.x, a.y);
          g.lineTo(b.x, b.y);
        }
      }
      g.stroke();
      g.setLineDash([]);
    }
    g.restore();
    if (state.showCams) drawCams(g, v, k);

    if (state.showVents) {
      const w = Math.max(8, 11 * k), h = Math.max(6, 8 * k);
      for (const vt of MAP.vents) {
        const [cx, cy] = toScreen(v, vt.x, vt.y);
        roundRect(g, cx - w / 2, cy - h / 2, w, h, h * 0.3);
        g.fillStyle = 'rgba(6, 10, 22, 0.95)';
        g.fill();
        g.strokeStyle = 'rgba(150, 230, 190, 0.85)';
        g.lineWidth = 1;
        g.stroke();
        g.beginPath();
        g.moveTo(cx - w * 0.28, cy - h * 0.15); g.lineTo(cx + w * 0.28, cy - h * 0.15);
        g.moveTo(cx - w * 0.28, cy + h * 0.18); g.lineTo(cx + w * 0.28, cy + h * 0.18);
        g.stroke();
      }
    }
    if (state.showLabels) {
      const fs = Math.max(9, Math.min(24, 12.5 * k));
      g.font = 'bold ' + fs + 'px ' + FONT;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      g.lineWidth = Math.max(2.5, fs * 0.3);
      g.strokeStyle = 'rgba(4, 8, 20, 0.9)';
      g.fillStyle = 'rgba(210, 224, 255, 0.82)';
      for (const lab of MAP.labels) {
        const [cx, cy] = toScreen(v, lab.x, lab.y);
        g.strokeText(lab.ja, cx, cy);
        g.fillText(lab.ja, cx, cy);
      }
    }
  }

  function tracePath(g, pts) {
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    if (pts.length === 1) { g.lineTo(pts[0][0] + 1e-4, pts[0][1]); return; }
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
      g.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
    }
    const last = pts[pts.length - 1];
    g.lineTo(last[0], last[1]);
  }
  function arrowHead(pts, wW) {
    const end = pts[pts.length - 1];
    const len = Math.max(13 * U, wW * 3.2);
    let back = null;
    for (let i = pts.length - 2; i >= 0; i--) {
      if (Math.hypot(end[0] - pts[i][0], end[1] - pts[i][1]) >= len * 0.7) { back = pts[i]; break; }
    }
    if (!back) back = pts[0];
    const dx = end[0] - back[0], dy = end[1] - back[1];
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) return null;
    const ux = dx / d, uy = dy / d;
    const tip = [end[0] + ux * len * 0.35, end[1] + uy * len * 0.35];
    const bx = end[0] - ux * len * 0.65, by = end[1] - uy * len * 0.65;
    const hw = len * 0.5;
    return [tip, [bx - uy * hw, by + ux * hw], [bx + uy * hw, by - ux * hw]];
  }
  function drawStroke(g, v, s) {
    if (!s.pts || !s.pts.length) return;
    g.save();
    g.transform(v.scale, 0, 0, -v.scale, v.ox, v.oy);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const wW = s.w * U;
    const outline = lum(s.color) < 0.42 ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.7)';
    const ow = 2.6 * U;
    const head = s.arrow && s.pts.length > 1 ? arrowHead(s.pts, wW) : null;
    tracePath(g, s.pts);
    g.strokeStyle = outline;
    g.lineWidth = wW + ow;
    g.stroke();
    if (head) {
      g.beginPath(); g.moveTo(head[0][0], head[0][1]); g.lineTo(head[1][0], head[1][1]); g.lineTo(head[2][0], head[2][1]); g.closePath();
      g.lineWidth = ow; g.stroke(); g.fillStyle = outline; g.fill();
    }
    tracePath(g, s.pts);
    g.strokeStyle = s.color;
    g.lineWidth = wW;
    g.stroke();
    if (head) {
      g.beginPath(); g.moveTo(head[0][0], head[0][1]); g.lineTo(head[1][0], head[1][1]); g.lineTo(head[2][0], head[2][1]); g.closePath();
      g.fillStyle = s.color; g.fill();
    }
    g.restore();
  }

  function drawCrew(g, cx, cy, h, hex) {
    const w = h * 0.72;
    const x0 = cx - w / 2 + h * 0.06;
    const top = cy - h / 2;
    const o = Math.max(1.2, h * 0.065);
    const parts = [
      () => roundRect(g, x0 - w * 0.24, cy - h * 0.2, w * 0.34, h * 0.46, w * 0.12),
      () => roundRect(g, x0, top, w, h * 0.84, w * 0.5, w * 0.2),
      () => roundRect(g, x0, top + h * 0.6, w * 0.42, h * 0.4, w * 0.14),
      () => roundRect(g, x0 + w * 0.58, top + h * 0.6, w * 0.42, h * 0.4, w * 0.14),
    ];
    g.lineJoin = 'round';
    g.strokeStyle = '#0a0c14';
    g.lineWidth = o * 2;
    for (const p of parts) { p(); g.stroke(); }
    g.fillStyle = shade(hex, -0.3);
    parts[0](); g.fill();
    g.fillStyle = hex;
    for (let i = 1; i < parts.length; i++) { parts[i](); g.fill(); }
    g.fillStyle = shade(hex, -0.35);
    g.fillRect(x0 + w * 0.42, top + h * 0.78, w * 0.16, h * 0.06);
    const vx = x0 + w * 0.6, vy = top + h * 0.3, rx = w * 0.42, ry = h * 0.135;
    g.beginPath(); g.ellipse(vx, vy, rx, ry, 0, 0, Math.PI * 2);
    g.fillStyle = '#93d4ec'; g.fill();
    g.lineWidth = o; g.strokeStyle = '#0a0c14'; g.stroke();
    g.beginPath(); g.ellipse(vx - rx * 0.05, vy + ry * 0.35, rx * 0.8, ry * 0.42, 0, 0, Math.PI);
    g.fillStyle = 'rgba(40, 90, 130, 0.45)'; g.fill();
    g.beginPath(); g.ellipse(vx + rx * 0.28, vy - ry * 0.3, rx * 0.3, ry * 0.28, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255,255,255,0.9)'; g.fill();
  }
  function drawBody(g, cx, cy, h, hex) {
    const w = h * 0.8;
    const x0 = cx - w / 2;
    const cut = cy - h * 0.08;
    const o = Math.max(1.2, h * 0.065);
    const bx = cx, btop = cut - h * 0.24, kr = h * 0.06;
    const parts = [
      () => roundRect(g, x0, cut, w, h * 0.34, 0, w * 0.2),
      () => roundRect(g, x0, cy + h * 0.08, w * 0.42, h * 0.34, w * 0.14),
      () => roundRect(g, x0 + w * 0.58, cy + h * 0.08, w * 0.42, h * 0.34, w * 0.14),
    ];
    const bone = () => {
      g.beginPath();
      g.rect(bx - h * 0.04, btop, h * 0.08, cut - btop + h * 0.02);
      g.moveTo(bx - kr * 0.8 + kr, btop); g.arc(bx - kr * 0.8, btop, kr, 0, Math.PI * 2);
      g.moveTo(bx + kr * 0.8 + kr, btop); g.arc(bx + kr * 0.8, btop, kr, 0, Math.PI * 2);
    };
    g.lineJoin = 'round';
    g.strokeStyle = '#0a0c14';
    g.lineWidth = o * 2;
    bone(); g.stroke();
    for (const p of parts) { p(); g.stroke(); }
    g.fillStyle = '#f4f1e8';
    bone(); g.fill();
    g.fillStyle = hex;
    for (const p of parts) { p(); g.fill(); }
    g.beginPath(); g.ellipse(cx, cut, w / 2, h * 0.07, 0, 0, Math.PI * 2);
    g.fillStyle = shade(hex, -0.45); g.fill();
    g.lineWidth = o; g.strokeStyle = '#0a0c14'; g.stroke();
    g.beginPath(); g.ellipse(cx, cut, w * 0.3, h * 0.035, 0, 0, Math.PI * 2);
    g.fillStyle = '#c33b4a'; g.fill();
    g.fillStyle = '#f4f1e8';
    g.fillRect(bx - h * 0.04, btop, h * 0.08, cut - btop);
    g.beginPath(); g.arc(bx - kr * 0.8, btop, kr, 0, Math.PI * 2); g.arc(bx + kr * 0.8, btop, kr, 0, Math.PI * 2); g.fill();
  }
  function drawBolt(g, cx, cy, s, color) {
    const pts = [[0.1, -0.5], [-0.3, 0.07], [-0.03, 0.07], [-0.14, 0.5], [0.3, -0.1], [0.03, -0.1]];
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(cx + p[0] * s, cy + p[1] * s) : g.moveTo(cx + p[0] * s, cy + p[1] * s)));
    g.closePath();
    g.fillStyle = color; g.fill();
  }
  function drawBulb(g, cx, cy, s, ink) {
    g.beginPath(); g.arc(cx, cy - s * 0.1, s * 0.27, 0, Math.PI * 2);
    g.fillStyle = '#ffffff'; g.fill();
    g.lineWidth = Math.max(1, s * 0.07); g.strokeStyle = ink; g.stroke();
    g.fillStyle = ink;
    g.fillRect(cx - s * 0.12, cy + s * 0.19, s * 0.24, s * 0.08);
    g.fillRect(cx - s * 0.09, cy + s * 0.29, s * 0.18, s * 0.07);
    g.beginPath();
    const rays = [[-0.47, -0.1, -0.36, -0.1], [0.36, -0.1, 0.47, -0.1], [-0.33, -0.44, -0.25, -0.36], [0.33, -0.44, 0.25, -0.36], [0, -0.52, 0, -0.43]];
    for (const r of rays) { g.moveTo(cx + r[0] * s, cy + r[1] * s); g.lineTo(cx + r[2] * s, cy + r[3] * s); }
    g.lineCap = 'round'; g.stroke();
  }
  function drawLabel(g, text, cx, top, fs, color) {
    g.font = 'bold ' + fs + 'px ' + FONT;
    g.textAlign = 'center';
    g.textBaseline = 'top';
    g.lineJoin = 'round';
    g.lineWidth = Math.max(2.5, fs * 0.34);
    g.strokeStyle = color && color.charAt(0) === '#' && lum(color) < 0.42 ? 'rgba(255, 255, 255, 0.9)' : 'rgba(3, 6, 14, 0.92)';
    g.strokeText(text, cx, top);
    g.fillStyle = color || '#ffffff';
    g.fillText(text, cx, top);
    return { w: g.measureText(text).width, h: fs * 1.15 };
  }
  function drawLightBadge(g, cx, cy, k, kind, text) {
    const off = kind === 'lightsOff';
    const s = state.tokenScale;
    const fs = Math.max(9, 12 * k * s), pd = 6 * k * s, ic = fs * 1.5;
    g.font = 'bold ' + fs + 'px ' + FONT;
    const tw = g.measureText(text || '').width;
    const bw = pd + ic + pd * 0.6 + tw + pd;
    const bh = fs + pd * 1.4;
    const x = cx - bw / 2, y = cy - bh / 2;
    roundRect(g, x, y, bw, bh, Math.min(bh / 2, 7 * k * s));
    g.fillStyle = off ? '#0f111b' : '#ffe36e';
    g.fill();
    g.lineWidth = Math.max(1.5, 2 * k * s);
    g.strokeStyle = off ? '#ffd23f' : '#fff8d6';
    g.stroke();
    const icx = x + pd + ic / 2;
    if (off) drawBolt(g, icx, cy, ic, '#ffd23f'); else drawBulb(g, icx, cy, ic, '#3a2e00');
    const tx = x + pd + ic + pd * 0.6;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = 'bold ' + fs + 'px ' + FONT;
    g.fillStyle = off ? '#ffffff' : '#2a2100';
    g.fillText(text || '', tx, cy);
    return { x: x, y: y, w: bw, h: bh };
  }
  function drawMarker(g, cx, cy, k, it) {
    const st = STAMPS[it.kind] || STAMPS.q;
    const r = 11 * k * state.tokenScale;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fillStyle = st.bg; g.fill();
    g.lineWidth = Math.max(1.5, 2 * k); g.strokeStyle = '#ffffff'; g.stroke();
    g.font = '900 ' + r * 1.35 + 'px ' + FONT;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffffff';
    g.fillText(st.glyph, cx, cy + r * 0.05);
    let bb = { x: cx - r, y: cy - r, w: r * 2, h: r * 2 };
    if (it.text) {
      const fs = Math.max(9, 11 * k * state.tokenScale);
      const lb = drawLabel(g, it.text, cx, cy + r + 2, fs);
      bb = unionBox(bb, { x: cx - lb.w / 2, y: cy + r + 2, w: lb.w, h: lb.h });
    }
    return bb;
  }
  function unionBox(a, b) {
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    return { x: x, y: y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
  }
  function drawVerdictPin(g, cx, cy, r, verdict, mad) {
    if (verdict > 0) {
      const bg = verdict === 1 ? '#f2f5fb' : verdict === 2 ? '#7d8498' : '#ff4d5e';
      const fg = verdict === 1 ? '#1d2333' : '#ffffff';
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fillStyle = bg; g.fill();
      g.lineWidth = Math.max(1, r * 0.18); g.strokeStyle = '#0a0c14'; g.stroke();
      g.font = '900 ' + r * 1.35 + 'px ' + FONT;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = fg;
      g.fillText(VERDICT[verdict], cx, cy + r * 0.06);
    }
    if (mad) {
      const mx = cx, my = cy + (verdict > 0 ? r * 2.1 : 0);
      g.beginPath(); g.arc(mx, my, r * 0.8, 0, Math.PI * 2);
      g.fillStyle = '#37d3bd'; g.fill();
      g.lineWidth = Math.max(1, r * 0.18); g.strokeStyle = '#0a0c14'; g.stroke();
      g.beginPath();
      g.moveTo(mx - r * 0.38, my); g.lineTo(mx - r * 0.08, my + r * 0.3); g.lineTo(mx + r * 0.4, my - r * 0.32);
      g.lineWidth = Math.max(1.2, r * 0.24); g.strokeStyle = '#06241f'; g.lineCap = 'round'; g.stroke();
    }
  }
  function drawItem(g, v, k, it) {
    const [sx, sy] = toScreen(v, it.x, it.y);
    const s = state.tokenScale;
    if (it.t === 'crew' || it.t === 'body') {
      const h = (it.t === 'crew' ? 30 : 34) * k * s;
      if (it.t === 'crew') drawCrew(g, sx, sy, h, hexOf(it.color)); else drawBody(g, sx, sy, h, hexOf(it.color));
      let bb = { x: sx - h * 0.48, y: sy - h * 0.5, w: h * 0.96, h: h };
      if (it.t === 'crew') {
        const p = P(it.color);
        if (p) drawVerdictPin(g, sx + h * 0.42, sy - h * 0.42, Math.max(5, 6.5 * k * s), p.verdict, p.mad);
      }
      if (state.showNames) {
        const fs = Math.max(9, 10.5 * k * s);
        const lb = drawLabel(g, pname(it.color), sx, sy + h * 0.5 + 1, fs, it.t === 'body' ? '#ffb3bd' : '#ffffff');
        bb = unionBox(bb, { x: sx - lb.w / 2, y: sy + h * 0.5 + 1, w: lb.w, h: lb.h });
      }
      return bb;
    }
    if (it.t === 'stamp') {
      if (it.kind === 'lightsOff' || it.kind === 'lightsOn') return drawLightBadge(g, sx, sy, k, it.kind, it.text);
      return drawMarker(g, sx, sy, k, it);
    }
    if (it.t === 'text') {
      const fs = Math.max(10, 15 * k * s);
      const text = it.text || (editing && editing.it === it ? '' : '文字');
      g.font = 'bold ' + fs + 'px ' + FONT;
      const w = Math.max(fs, g.measureText(text).width);
      if (text) drawLabel(g, text, sx, sy - fs * 0.58, fs, it.color || '#ffffff');
      return { x: sx - w / 2, y: sy - fs * 0.6, w: w, h: fs * 1.2 };
    }
    return { x: sx, y: sy, w: 0, h: 0 };
  }

  const bbox = new WeakMap();
  let lastDrawn = [];
  function paintBoard(g, w, h, v, round, live) {
    g.fillStyle = '#070b17';
    g.fillRect(0, 0, w, h);
    if (!MAP) {
      g.fillStyle = '#8f9ab5'; g.font = 'bold 14px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('地図を読み込み中…', w / 2, h / 2);
      return;
    }
    const k = U * v.scale;
    drawMap(g, v, k);
    for (const it of round.items) if (it.t === 'stroke') drawStroke(g, v, it);
    if (live && gest && gest.type === 'draw') drawStroke(g, v, gest.stroke);
    const list = round.items.filter((it) => it.t !== 'stroke').sort((a, b) => (ORDER[a.t] || 0) - (ORDER[b.t] || 0));
    for (const it of list) {
      const bb = drawItem(g, v, k, it);
      if (live) bbox.set(it, bb);
    }
    if (live) lastDrawn = list;
  }
  function render() {
    drawQueued = false;
    const g = ctx;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintBoard(g, W, H, view, curRound(), true);
    if (!MAP) return;
    const k = U * view.scale;
    if (selected != null) {
      const it = lastDrawn.find((x) => x.id === selected);
      const bb = it && bbox.get(it);
      if (bb) {
        g.setLineDash([5, 4]);
        g.strokeStyle = '#8fb0ff';
        g.lineWidth = 1.5;
        roundRect(g, bb.x - 4, bb.y - 4, bb.w + 8, bb.h + 8, 6);
        g.stroke();
        g.setLineDash([]);
      }
    }
    if (armed && hover) {
      g.globalAlpha = 0.6;
      drawItem(g, view, k, Object.assign({ x: hover[0], y: hover[1] }, ghostOf(armed)));
      g.globalAlpha = 1;
    }
    if (tool === 'eraser' && !armed && cursor) {
      g.beginPath(); g.arc(cursor.x, cursor.y, ERASE_R, 0, Math.PI * 2);
      g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,0.9)'; g.setLineDash([4, 3]); g.stroke(); g.setLineDash([]);
    }
  }
  function ghostOf(a) {
    if (a.t === 'crew' || a.t === 'body') return { t: a.t, color: a.color };
    if (a.t === 'stamp') return { t: 'stamp', kind: a.kind, text: STAMPS[a.kind].badge ? STAMPS[a.kind].label : '' };
    return { t: 'text', text: '文字', color: state.pen.color };
  }

  let tool = 'move';
  let armed = null;
  let hover = null;
  let cursor = null;
  let selected = null;
  let gest = null;
  let spaceDown = false;
  const pointers = new Map();
  const ERASE_R = 12;

  function localPos(e) {
    const r = cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function hitItem(x, y) {
    for (let i = lastDrawn.length - 1; i >= 0; i--) {
      const it = lastDrawn[i];
      const bb = bbox.get(it);
      if (bb && x >= bb.x - 4 && x <= bb.x + bb.w + 4 && y >= bb.y - 4 && y <= bb.y + bb.h + 4) return it;
    }
    return null;
  }
  function segDist(px, py, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const L = dx * dx + dy * dy;
    let t = L ? ((px - a[0]) * dx + (py - a[1]) * dy) / L : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
  }
  function strokeHit(s, p, r) {
    const w = toWorld(view, p.x, p.y);
    const tol = r / view.scale + (s.w * U) / 2;
    const pts = s.pts;
    if (pts.length === 1) return Math.hypot(pts[0][0] - w[0], pts[0][1] - w[1]) <= tol;
    for (let i = 1; i < pts.length; i++) if (segDist(w[0], w[1], pts[i - 1], pts[i]) <= tol) return true;
    return false;
  }
  function hitStroke(p) {
    const items = curRound().items;
    for (let i = items.length - 1; i >= 0; i--) if (items[i].t === 'stroke' && strokeHit(items[i], p, 6)) return items[i];
    return null;
  }
  function removeItem(it) {
    const before = snap();
    const r = curRound();
    r.items = r.items.filter((x) => x !== it);
    if (selected === it.id) selected = null;
    commit(before);
  }
  function eraseAt(p) {
    const items = curRound().items;
    let removed = false;
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      let hit = false;
      if (it.t === 'stroke') hit = strokeHit(it, p, ERASE_R);
      else {
        const bb = bbox.get(it);
        if (bb) {
          const nx = Math.max(bb.x, Math.min(p.x, bb.x + bb.w)), ny = Math.max(bb.y, Math.min(p.y, bb.y + bb.h));
          hit = Math.hypot(nx - p.x, ny - p.y) <= ERASE_R * 0.6;
        }
      }
      if (hit) { items.splice(i, 1); removed = true; if (selected === it.id) selected = null; }
    }
    if (removed && gest) gest.hitAny = true;
    requestDraw();
  }

  function placeArmed(p, keep) {
    if (!MAP) return;
    const a = armed;
    const w = toWorld(view, p.x, p.y);
    const before = snap();
    const it = { id: nid(), t: a.t, x: r3(w[0]), y: r3(w[1]) };
    let msg = '';
    if (a.t === 'crew' || a.t === 'body') it.color = a.color;
    if (a.t === 'stamp') {
      it.kind = a.kind;
      it.text = STAMPS[a.kind].badge ? STAMPS[a.kind].label : '';
    }
    if (a.t === 'text') { it.text = ''; it.color = state.pen.color; }
    curRound().items.push(it);
    if (a.t === 'body') {
      const pl = P(a.color);
      if (pl && pl.life === 'alive') {
        pl.life = 'dead';
        pl.lifeRound = state.cur + 1;
        msg = pname(a.color) + ' を「死亡」にしました（↶ で戻せます）';
      }
    }
    selected = it.id;
    if (!keep) disarm();
    commit(before);
    if (msg) toast(msg);
    if (a.t === 'text') setTimeout(() => openEditor(it, true), 0);
  }

  cv.addEventListener('pointerdown', (e) => {
    if (e.button === 2) return;
    closeEditor(true);
    e.preventDefault();
    cv.setPointerCapture(e.pointerId);
    const p = localPos(e);
    pointers.set(e.pointerId, p);
    if (pointers.size >= 2) { abortGesture(); startPinch(); return; }
    if (e.button === 1 || spaceDown || past) { gest = { type: 'pan', last: p }; return; }
    if (armed) { placeArmed(p, e.shiftKey); return; }
    if (!MAP) return;
    if (tool === 'pen') {
      gest = { type: 'draw', last: p, stroke: { t: 'stroke', id: nid(), color: state.pen.color, w: state.pen.width, arrow: !!state.pen.arrow, pts: [roundPt(toWorld(view, p.x, p.y))] } };
      requestDraw();
      return;
    }
    if (tool === 'eraser') { gest = { type: 'erase', before: snap(), hitAny: false }; eraseAt(p); return; }
    const hit = hitItem(p.x, p.y);
    if (hit) {
      selected = hit.id;
      gest = { type: 'drag', item: hit, before: snap(), start: p, ox: hit.x, oy: hit.y, moved: false };
    } else {
      selected = null;
      gest = { type: 'pan', last: p };
    }
    requestDraw();
  });
  function roundPt(w) { return [r3(w[0]), r3(w[1])]; }
  cv.addEventListener('pointermove', (e) => {
    const p = localPos(e);
    cursor = p;
    if (armed) { hover = toWorld(view, p.x, p.y); requestDraw(); }
    if (tool === 'eraser') requestDraw();
    if (!pointers.has(e.pointerId)) { updateCursor(p); return; }
    pointers.set(e.pointerId, p);
    if (!gest) return;
    if (gest.type === 'pinch') { pinchMove(); return; }
    if (gest.type === 'pan') {
      view.ox += p.x - gest.last.x; view.oy += p.y - gest.last.y;
      gest.last = p; view.fitted = false; requestDraw();
      return;
    }
    if (gest.type === 'draw') {
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ce of evs.length ? evs : [e]) {
        const q = localPos(ce);
        if (Math.hypot(q.x - gest.last.x, q.y - gest.last.y) < 1.5) continue;
        gest.stroke.pts.push(roundPt(toWorld(view, q.x, q.y)));
        gest.last = q;
      }
      requestDraw();
      return;
    }
    if (gest.type === 'erase') { eraseAt(p); return; }
    if (gest.type === 'drag') {
      if (!gest.moved && Math.hypot(p.x - gest.start.x, p.y - gest.start.y) < 3) return;
      gest.moved = true;
      gest.item.x = r3(gest.ox + (p.x - gest.start.x) / view.scale);
      gest.item.y = r3(gest.oy - (p.y - gest.start.y) / view.scale);
      requestDraw();
    }
  });
  function endPointer(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (!gest) return;
    if (gest.type === 'pinch') { if (pointers.size === 0) gest = null; return; }
    if (pointers.size > 0) return;
    const g0 = gest;
    gest = null;
    if (g0.type === 'draw') {
      if (e.type === 'pointercancel') { requestDraw(); return; }
      const before = snap();
      curRound().items.push(g0.stroke);
      commit(before);
    } else if (g0.type === 'erase') {
      if (g0.hitAny) commit(g0.before); else requestDraw();
    } else if (g0.type === 'drag') {
      if (g0.moved) commit(g0.before); else requestDraw();
    }
  }
  cv.addEventListener('pointerup', endPointer);
  cv.addEventListener('pointercancel', endPointer);
  cv.addEventListener('pointerleave', () => { cursor = null; if (armed && !trayDrag) { hover = null; } requestDraw(); });
  function abortGesture() {
    if (!gest) return;
    if (gest.type === 'drag' && gest.moved) { gest.item.x = gest.ox; gest.item.y = gest.oy; }
    if (gest.type === 'erase' && gest.hitAny) commit(gest.before);
    gest = null;
  }
  function startPinch() {
    const ps = [...pointers.values()];
    const c = { x: (ps[0].x + ps[1].x) / 2, y: (ps[0].y + ps[1].y) / 2 };
    gest = { type: 'pinch', d0: Math.max(10, Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y)), scale0: view.scale, world: toWorld(view, c.x, c.y) };
  }
  function pinchMove() {
    const ps = [...pointers.values()];
    if (ps.length < 2) return;
    const c = { x: (ps[0].x + ps[1].x) / 2, y: (ps[0].y + ps[1].y) / 2 };
    const d = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y);
    const s = clampScale(gest.scale0 * d / gest.d0);
    view.scale = s;
    view.ox = c.x - gest.world[0] * s;
    view.oy = c.y + gest.world[1] * s;
    view.fitted = false;
    requestDraw();
  }
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    const f = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015));
    zoomAt(localPos(e), f);
  }, { passive: false });
  cv.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (past) return;
    if (armed) { disarm(); return; }
    const p = localPos(e);
    const it = hitItem(p.x, p.y) || hitStroke(p);
    if (it) removeItem(it);
  });
  cv.addEventListener('dblclick', (e) => {
    if (past) return;
    const p = localPos(e);
    const it = hitItem(p.x, p.y);
    if (it && (it.t === 'stamp' || it.t === 'text')) openEditor(it, false);
  });
  function updateCursor(p) {
    if (armed) cv.style.cursor = 'copy';
    else if (spaceDown || past) cv.style.cursor = 'grab';
    else if (tool === 'pen') cv.style.cursor = 'crosshair';
    else if (tool === 'eraser') cv.style.cursor = 'none';
    else cv.style.cursor = p && hitItem(p.x, p.y) ? 'move' : 'grab';
  }

  const editor = $('#editor');
  const edText = $('#ed-text');
  let editing = null;
  function openEditor(it, isNew) {
    closeEditor(true);
    editing = { it: it, isNew: isNew, undoLen: undoStack.length };
    requestDraw();
    edText.value = it.text || '';
    edText.placeholder = it.t === 'text' ? '文字を入れる' : '一言（なくてもよい）';
    editor.hidden = false;
    let bb = bbox.get(it);
    if (!bb) { const sp = toScreen(view, it.x, it.y); bb = { x: sp[0], y: sp[1] - 10, w: 0, h: 20 }; }
    const ew = editor.offsetWidth, eh = editor.offsetHeight;
    let x = bb.x + bb.w / 2 - ew / 2, y = bb.y + bb.h + 8;
    if (y + eh > H - 4) y = bb.y - eh - 8;
    x = Math.max(4, Math.min(W - ew - 4, x));
    y = Math.max(4, Math.min(H - eh - 4, y));
    editor.style.left = x + 'px';
    editor.style.top = y + 'px';
    edText.focus();
    edText.select();
  }
  function closeEditor(ok) {
    if (!editing) return;
    const it = editing.it, isNew = editing.isNew, undoLen = editing.undoLen;
    editing = null;
    editor.hidden = true;
    const round = state.rounds.find((r) => r.items.includes(it));
    if (!round) { requestDraw(); return; }
    const text = ok ? edText.value.trim() : (it.text || '');
    if (it.t === 'text' && !text) {
      round.items = round.items.filter((x) => x !== it);
      if (selected === it.id) selected = null;
      if (isNew && undoStack.length && undoStack.length === undoLen) { undoStack.pop(); save(); renderUI(); requestDraw(); }
      else commit(snapWith(round, it));
      return;
    }
    if (text === (it.text || '')) { requestDraw(); return; }
    if (isNew) { it.text = text; save(); requestDraw(); return; }
    const before = snap();
    it.text = text;
    commit(before);
  }
  function snapWith(round, it) {
    round.items.push(it);
    const s = snap();
    round.items = round.items.filter((x) => x !== it);
    return s;
  }
  edText.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); closeEditor(true); } else if (e.key === 'Escape') { e.preventDefault(); closeEditor(false); } });
  $('#ed-ok').addEventListener('click', () => closeEditor(true));

  function setTool(t) {
    tool = t;
    disarm();
    document.querySelectorAll('.tool').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
    updateCursor(cursor);
    requestDraw();
  }
  document.querySelectorAll('.tool').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
  function renderPalette() {
    const box = $('#pen-colors');
    box.innerHTML = '';
    const list = state.players.map((p) => ({ hex: hexOf(p.color), name: pname(p.color) }));
    list.push({ hex: '#ffffff', name: '白いペン' }, { hex: '#ffe600', name: '黄色いペン' });
    for (const c of list) {
      const b = el('button', 'sw' + (state.pen.color.toLowerCase() === c.hex.toLowerCase() ? ' on' : ''));
      b.type = 'button';
      b.style.background = c.hex;
      b.title = c.name;
      b.addEventListener('click', () => { state.pen.color = c.hex; save(); renderPalette(); setTool('pen'); });
      box.append(b);
    }
    document.querySelectorAll('.pw').forEach((b) => b.classList.toggle('on', +b.dataset.w === state.pen.width));
    $('#btn-arrow').classList.toggle('on', !!state.pen.arrow);
  }
  document.querySelectorAll('.pw').forEach((b) => b.addEventListener('click', () => { state.pen.width = +b.dataset.w; save(); renderPalette(); setTool('pen'); }));
  $('#btn-arrow').addEventListener('click', () => { state.pen.arrow = !state.pen.arrow; save(); renderPalette(); setTool('pen'); });
  $('#btn-undo').addEventListener('click', undo);
  $('#btn-redo').addEventListener('click', redo);
  $('#btn-fit').addEventListener('click', fitView);
  $('#btn-clear').addEventListener('click', () => {
    const r = curRound();
    if (!r.items.length) return;
    if (!confirm('R' + (state.cur + 1) + ' の線とスタンプを全部消しますか？（↶ で戻せます）')) return;
    const before = snap();
    r.items = [];
    selected = null;
    commit(before);
  });
  $('#btn-png').addEventListener('click', exportPng);
  function updateUndo() {
    $('#btn-undo').disabled = !undoStack.length;
    $('#btn-redo').disabled = !redoStack.length;
  }

  function iconCanvas(size, fn) {
    const c = document.createElement('canvas');
    const d = window.devicePixelRatio || 1;
    c.width = Math.round(size * d); c.height = Math.round(size * d);
    c.style.width = size + 'px'; c.style.height = size + 'px';
    const g = c.getContext('2d');
    g.setTransform(d, 0, 0, d, 0, 0);
    fn(g, size);
    return c;
  }
  const crewIcon = (hex, size) => iconCanvas(size, (g, s) => drawCrew(g, s / 2, s / 2, s * 0.84, hex));
  const bodyIcon = (hex, size) => iconCanvas(size, (g, s) => drawBody(g, s / 2, s / 2, s * 0.9, hex));
  function stampIcon(kind, size) {
    return iconCanvas(size, (g, s) => {
      if (kind === 'lightsOff') {
        roundRect(g, 2, 2, s - 4, s - 4, 6); g.fillStyle = '#0f111b'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#ffd23f'; g.stroke();
        drawBolt(g, s / 2, s / 2, s * 0.62, '#ffd23f');
      } else if (kind === 'lightsOn') {
        roundRect(g, 2, 2, s - 4, s - 4, 6); g.fillStyle = '#ffe36e'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff8d6'; g.stroke();
        drawBulb(g, s / 2, s / 2 + 1, s * 0.62, '#3a2e00');
      } else if (kind === 'text') {
        g.font = '900 ' + s * 0.55 + 'px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = 3; g.strokeStyle = '#03060e'; g.strokeText('あ', s / 2, s / 2 + 1); g.fillStyle = '#fff'; g.fillText('あ', s / 2, s / 2 + 1);
      } else {
        const st = STAMPS[kind];
        g.beginPath(); g.arc(s / 2, s / 2, s * 0.36, 0, Math.PI * 2); g.fillStyle = st.bg; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
        g.font = '900 ' + s * 0.45 + 'px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(st.glyph, s / 2, s / 2 + 1);
      }
    });
  }
  function trayItem(spec, icon, label, title, out) {
    const b = el('button', 'titem' + (out ? ' out' : ''));
    b.type = 'button';
    b.dataset.drag = spec.t;
    if (spec.color) b.dataset.color = spec.color;
    if (spec.kind) b.dataset.kind = spec.kind;
    b.title = title;
    b.append(icon);
    if (label) b.append(el('span', 'tl', label));
    return b;
  }
  function renderTray() {
    const crew = $('#tray-crew'), body = $('#tray-body'), stamp = $('#tray-stamp');
    crew.innerHTML = ''; body.innerHTML = ''; stamp.innerHTML = '';
    if (!state.players.length) {
      crew.append(el('span', 'tray-empty', '「メンバーと設定」で部屋にいる色を選ぶと、ここに出ます'));
    }
    for (const p of state.players) {
      const out = p.life !== 'alive';
      crew.append(trayItem({ t: 'crew', color: p.color }, crewIcon(hexOf(p.color), 32), '', pname(p.color) + '（クルー）を置く', out));
      body.append(trayItem({ t: 'body', color: p.color }, bodyIcon(hexOf(p.color), 32), '', pname(p.color) + ' の死体を置く（置くと「死亡」になります）', false));
    }
    stamp.append(trayItem({ t: 'stamp', kind: 'lightsOff' }, stampIcon('lightsOff', 30), '停電開始', '停電開始（停電が始まったときにいた場所）'));
    stamp.append(trayItem({ t: 'stamp', kind: 'lightsOn' }, stampIcon('lightsOn', 30), '停電明け', '停電明け（停電が明けたときにいた場所）'));
    stamp.append(trayItem({ t: 'stamp', kind: 'see' }, stampIcon('see', 30), '目撃', '目撃した場所（！）'));
    stamp.append(trayItem({ t: 'stamp', kind: 'q' }, stampIcon('q', 30), '気になる', '気になる場所（？）'));
    stamp.append(trayItem({ t: 'text' }, stampIcon('text', 30), '文字', '文字を書く'));
    markArmed();
  }
  function specOf(elm) {
    const s = { t: elm.dataset.drag };
    if (elm.dataset.color) s.color = elm.dataset.color;
    if (elm.dataset.kind) s.kind = elm.dataset.kind;
    return s;
  }
  const sameSpec = (a, b) => !!a && !!b && a.t === b.t && a.color === b.color && a.kind === b.kind;
  function arm(spec) {
    closeEditor(true);
    armed = spec;
    selected = null;
    markArmed();
    updateCursor(cursor);
    requestDraw();
  }
  function disarm() {
    if (!armed) return;
    armed = null;
    hover = null;
    markArmed();
    updateCursor(cursor);
    requestDraw();
  }
  function markArmed() {
    document.querySelectorAll('[data-drag]').forEach((b) => b.classList.toggle('armed', sameSpec(armed, specOf(b))));
  }
  let trayDrag = null;
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest && e.target.closest('[data-drag]');
    if (!b || e.button !== 0) return;
    e.preventDefault();
    const spec = specOf(b);
    const was = sameSpec(armed, spec);
    arm(spec);
    try { b.setPointerCapture(e.pointerId); } catch (err) { }
    trayDrag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false, was: was, el: b };
  });
  function overBoard(e) {
    const r = cv.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  }
  document.addEventListener('pointermove', (e) => {
    if (!trayDrag || e.pointerId !== trayDrag.id) return;
    if (!trayDrag.moved && Math.hypot(e.clientX - trayDrag.x0, e.clientY - trayDrag.y0) > 6) trayDrag.moved = true;
    if (trayDrag.moved) {
      if (overBoard(e)) { const p = localPos(e); hover = toWorld(view, p.x, p.y); } else hover = null;
      requestDraw();
    }
  });
  function endTrayDrag(e) {
    if (!trayDrag || e.pointerId !== trayDrag.id) return;
    const d = trayDrag;
    trayDrag = null;
    if (d.moved) {
      if (e.type === 'pointerup' && overBoard(e) && armed) placeArmed(localPos(e), false);
      else disarm();
    } else if (d.was) {
      disarm();
    }
  }
  document.addEventListener('pointerup', endTrayDrag);
  document.addEventListener('pointercancel', endTrayDrag);

  window.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]')) return;
    const tag = (e.target && e.target.tagName) || '';
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'c') { toggleCams(); return; }
    if (k === 'm') { toggleMapMode(); return; }
    if (past && k !== 'f') return;
    if (k === 'v') setTool('move');
    else if (k === 'p') setTool('pen');
    else if (k === 'e') setTool('eraser');
    else if (k === 'f') fitView();
    else if (k === 'escape') { if (armed) disarm(); else { selected = null; requestDraw(); } }
    else if (k === 'delete' || k === 'backspace') {
      const it = curRound().items.find((x) => x.id === selected);
      if (it) { e.preventDefault(); removeItem(it); }
    } else if (k === ' ') { e.preventDefault(); if (!spaceDown) { spaceDown = true; updateCursor(cursor); } }
  });
  window.addEventListener('keyup', (e) => { if (e.key === ' ') { spaceDown = false; updateCursor(cursor); } });

  function renderRounds() {
    const box = $('#rounds');
    box.innerHTML = '';
    state.rounds.forEach((r, i) => {
      const b = el('button', 'rtab' + (i === state.cur ? ' on' : ''));
      b.type = 'button';
      b.append(document.createTextNode('R' + (i + 1)));
      if (r.meeting) b.append(el('span', 'mk'));
      b.title = r.meeting ? '会議' + (i + 1) + ': ' + meetingOneLine(r.meeting) : (!past && i === state.rounds.length - 1 ? 'いまのラウンド（まだ会議の記録なし）' : '会議の記録なし');
      b.addEventListener('click', () => switchRound(i));
      if (!past && i === state.rounds.length - 1 && i > 0) {
        const x = el('span', 'del', '✕');
        x.title = 'このラウンドを消す';
        x.addEventListener('click', (e) => { e.stopPropagation(); deleteLastRound(); });
        b.append(x);
      }
      box.append(b);
    });
    const add = el('button', 'rtab add', '＋');
    add.type = 'button';
    add.title = '次のラウンドを足す（会議を記録しないで進む）';
    add.addEventListener('click', () => {
      const before = snap();
      state.rounds.push(newRound());
      state.cur = state.rounds.length - 1;
      selected = null;
      commit(before);
    });
    if (!past) box.append(add);
    const on = box.querySelector('.rtab.on');
    if (on) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function switchRound(i) {
    closeEditor(true);
    if (i === state.cur) return;
    state.cur = i;
    selected = null;
    save(); renderUI(); requestDraw();
  }
  function deleteLastRound() {
    const i = state.rounds.length - 1;
    const r = state.rounds[i];
    if ((r.items.length || r.meeting) && !confirm('R' + (i + 1) + ' を消しますか？ 盤面' + (r.meeting ? 'と会議の記録' : '') + 'も消えます（↶ で戻せます）')) return;
    const before = snap();
    if (r.meeting) unapplyMeeting(i, r.meeting, null);
    state.rounds.pop();
    state.cur = Math.min(state.cur, state.rounds.length - 1);
    selected = null;
    commit(before);
  }

  function outBefore(p, n) {
    if (!p || p.life === 'alive') return false;
    const lr = p.lifeRound || 0;
    return p.life === 'dead' ? lr <= n : lr < n;
  }
  function dot(color, text) {
    const d = el('span', 'cdot', text == null ? '' : String(text));
    d.style.background = hexOf(color);
    d.title = pname(color);
    return d;
  }
  function renderSummary() {
    const box = $('#summary');
    box.innerHTML = '';
    const ps = state.players;
    const alive = ps.filter((p) => p.life === 'alive');
    const r1 = el('div', 'srow');
    r1.append(el('b', '', '生存'));
    const big = el('span', 'big', alive.length + ' / ' + ps.length + ' 人');
    r1.append(big);
    r1.append(el('span', 'cnt', 'いま R' + (state.cur + 1) + ' を表示中'));
    box.append(r1);

    const r2 = el('div', 'srow');
    r2.append(el('b', '', 'マッド未否定（生存）'));
    const d2 = el('span', 'dots');
    let madCnt = 0;
    ps.forEach((p) => {
      const on = p.life === 'alive' && !p.mad;
      if (on) madCnt++;
      const d = dot(p.color);
      if (!on) d.classList.add('off');
      d.title = pname(p.color) + (p.life !== 'alive' ? '（' + LIFE_LABEL[p.life] + '）' : p.mad ? '（マッド否定ずみ）' : '（まだ否定できていない）');
      d2.append(d);
    });
    r2.append(d2);
    r2.append(el('span', 'cnt', madCnt + ' 人'));
    box.append(r2);

    const r3_ = el('div', 'srow');
    r3_.append(el('b', '', 'ボタンが残っている'));
    const d3 = el('span', 'dots');
    let total = 0;
    ps.forEach((p) => {
      const n = p.life === 'alive' ? buttonsLeft(p.color) : 0;
      total += n;
      const d = dot(p.color, state.buttonsPerPlayer > 1 && n ? n : null);
      if (!n) d.classList.add('off');
      d.title = pname(p.color) + '：' + (p.life !== 'alive' ? LIFE_LABEL[p.life] : 'ボタン残り ' + n + ' 回');
      d3.append(d);
    });
    r3_.append(d3);
    r3_.append(el('span', 'cnt', '計 ' + total + ' 回'));
    box.append(r3_);
  }
  function renderPlayers() {
    const list = $('#player-list');
    list.innerHTML = '';
    if (!state.players.length) {
      const e = el('div', 'empty');
      e.append(el('p', '', past ? 'メンバーの記録がありません。' : 'まだメンバーがいません。'));
      if (past) { list.append(e); return; }
      const b = el('button', 'btn accent', 'メンバーを選ぶ');
      b.type = 'button';
      b.addEventListener('click', openMembers);
      e.append(b);
      list.append(e);
      return;
    }
    for (const p of state.players) {
      const row = el('div', 'prow ' + p.life);
      row.dataset.color = p.color;
      const ic = crewIcon(hexOf(p.color), 36);
      ic.className = 'pico';
      ic.dataset.drag = 'crew';
      ic.dataset.color = p.color;
      ic.title = '押して盤面に置く（引っぱってもOK）';
      row.append(ic);
      const main = el('div', 'pmain');
      const l1 = el('div', 'pl1');
      const nm = el('span', 'pname', pname(p.color));
      if (p.life !== 'alive') nm.append(el('span', 'when', 'R' + (p.lifeRound || '?')));
      nm.title = pname(p.color);
      l1.append(nm);
      const v = el('button', 'chip v v' + p.verdict, VERDICT[p.verdict]);
      v.type = 'button'; v.dataset.act = 'verdict';
      v.title = VERDICT_HINT[p.verdict] + '｜押すたびに ？→白→灰→黒（右クリックで戻る）';
      l1.append(v);
      const m = el('button', 'chip mad' + (p.mad ? ' on' : ''), p.mad ? '✓マッド否定' : 'マッド否定');
      m.type = 'button'; m.dataset.act = 'mad';
      m.title = p.mad ? 'マッドではないと分かっている（押すと取り消し）' : 'マッドではないと分かったら押す';
      l1.append(m);
      const bpp = state.buttonsPerPlayer;
      const left = buttonsLeft(p.color);
      if (bpp <= 3) {
        const pips = el('span', 'pips');
        for (let i = 0; i < bpp; i++) {
          const pip = el('button', 'pip' + (i < left ? ' on' : ''));
          pip.type = 'button'; pip.dataset.act = 'pip'; pip.dataset.i = String(i);
          pip.title = '緊急ボタン 残り ' + left + ' / ' + bpp + '（赤い丸を押すと「使った」、空の丸を押すと戻す）';
          pips.append(pip);
        }
        if (!bpp) pips.append(el('span', 'none', '—'));
        l1.append(pips);
      } else {
        const c = el('button', 'pcount', '残' + left + '/' + bpp);
        c.type = 'button'; c.dataset.act = 'count';
        c.title = '緊急ボタンの残り（押すと1回使う・右クリックで戻す）';
        l1.append(c);
      }
      const lf = el('button', 'chip life ' + p.life, LIFE_LABEL[p.life]);
      lf.type = 'button'; lf.dataset.act = 'life';
      lf.title = '押すたびに 生存→死亡→追放（右クリックで戻る）';
      l1.append(lf);
      main.append(l1);
      if (past) {
        if (p.memo) main.append(el('div', 'pmemo-text', p.memo));
        row.append(main);
        list.append(row);
        continue;
      }
      const memo = el('input', 'pmemo');
      memo.type = 'text';
      memo.value = p.memo || '';
      memo.placeholder = 'メモ（CO・アリバイ・タスク目視・マッド否定の理由など）';
      memo.maxLength = 120;
      let before = null;
      memo.addEventListener('focus', () => { before = snap(); });
      memo.addEventListener('input', () => { p.memo = memo.value; save(); });
      memo.addEventListener('change', () => { if (before) commit(before, true); before = null; });
      main.append(memo);
      row.append(main);
      list.append(row);
    }
  }
  function playerAct(color, act, i, back) {
    const p = P(color);
    if (!p) return;
    const before = snap();
    if (act === 'verdict') p.verdict = (p.verdict + (back ? 3 : 1)) % 4;
    else if (act === 'mad') p.mad = !p.mad;
    else if (act === 'life') {
      p.life = back ? LIFE_PREV[p.life] : LIFE_NEXT[p.life];
      p.lifeRound = p.life === 'alive' ? null : state.cur + 1;
    } else if (act === 'pip' || act === 'count') {
      const used = buttonsUsed(color);
      const left = state.buttonsPerPlayer - used;
      let want = used;
      if (act === 'pip') want = (+i < left && !back) ? used + 1 : used - 1;
      else want = back ? used - 1 : used + 1;
      want = Math.max(0, Math.min(state.buttonsPerPlayer, want));
      p.btnAdj = want - derivedUsed(color);
    }
    commit(before);
  }
  $('#player-list').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    playerAct(b.closest('.prow').dataset.color, b.dataset.act, b.dataset.i, false);
  });
  $('#player-list').addEventListener('contextmenu', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    e.preventDefault();
    if (b.dataset.act === 'mad') return;
    playerAct(b.closest('.prow').dataset.color, b.dataset.act, b.dataset.i, true);
  });

  document.querySelectorAll('.stab').forEach((b) => b.addEventListener('click', () => showSideTab(b.dataset.tab)));
  function showSideTab(t) {
    document.querySelectorAll('.stab').forEach((x) => x.classList.toggle('on', x.dataset.tab === t));
    $('#tab-members').hidden = t !== 'members';
    $('#tab-meetings').hidden = t !== 'meetings';
  }

  function tally(votes) {
    const t = {};
    for (const k of Object.keys(votes || {})) { const v = votes[k]; if (v) t[v] = (t[v] || 0) + 1; }
    return t;
  }
  function autoResult(votes) {
    const t = tally(votes);
    const keys = Object.keys(t);
    if (!keys.length) return null;
    const max = Math.max.apply(null, keys.map((k) => t[k]));
    const tops = keys.filter((k) => t[k] === max);
    if (tops.length > 1) return { type: 'tie', target: '' };
    if (tops[0] === 'skip') return { type: 'skip', target: '' };
    return { type: 'eject', target: tops[0] };
  }
  function meetingOneLine(m) {
    const parts = [];
    if (m.kind) parts.push((m.kind === 'button' ? '緊急ボタン' : '死体通報') + (m.caller ? '（' + pname(m.caller) + '）' : ''));
    if (m.bodies && m.bodies.length) parts.push('死体 ' + m.bodies.map(pname).join('・'));
    const r = m.result || {};
    if (r.type === 'eject' && r.target) parts.push('追放 ' + pname(r.target));
    else if (r.type === 'skip') parts.push('スキップ');
    else if (r.type === 'tie') parts.push('同数で追放なし');
    return parts.join(' ／ ') || '（中身なし）';
  }
  function renderMeetings() {
    const box = $('#meeting-list');
    box.innerHTML = '';
    state.rounds.forEach((r, i) => {
      const m = r.meeting;
      const card = el('div', 'mcard' + (i === state.cur ? ' cur' : ''));
      const h = el('h4');
      h.append(document.createTextNode('会議' + (i + 1)));
      if (m && m.time) h.append(el('span', 't', m.time));
      h.append(el('span', 'r', 'R' + (i + 1) + ' のあと' + (i === state.cur ? '・盤面を表示中' : '')));
      card.append(h);
      if (!m) {
        card.append(el('div', 'mnone', past ? '会議の記録なし' : i === state.rounds.length - 1 ? 'まだ会議の記録がありません。' : '会議の記録なし（＋で進んだラウンド）'));
      } else {
        const line = (label, node) => { const d = el('div', 'mline'); d.append(el('b', '', label)); d.append(node); card.append(d); };
        if (m.kind) line('きっかけ', el('span', '', (m.kind === 'button' ? '緊急ボタン' : '死体通報') + (m.caller ? '：' + pname(m.caller) : '')));
        if (m.bodies && m.bodies.length) line('死体', el('span', '', m.bodies.map(pname).join('、')));
        const t = tally(m.votes);
        const res = m.result || {};
        let resNode;
        if (res.type === 'eject' && res.target) resNode = el('span', 'res-eject', '追放：' + pname(res.target) + (t[res.target] ? '（' + t[res.target] + '票）' : ''));
        else if (res.type === 'skip') resNode = el('span', 'res-skip', 'スキップ（追放なし）' + (t.skip ? '（' + t.skip + '票）' : ''));
        else if (res.type === 'tie') resNode = el('span', 'res-skip', '同数（追放なし）');
        else resNode = el('span', 'mnone', '未入力');
        line('結果', resNode);
        const targets = Object.keys(t).sort((a, b) => t[b] - t[a]);
        if (targets.length) {
          const vs = el('span', 'mvotes');
          for (const tg of targets) {
            const mv = el('span', 'mv');
            const who = Object.keys(m.votes).filter((v) => m.votes[v] === tg);
            mv.append(el('b', '', (tg === 'skip' ? 'スキップ' : pname(tg)) + ' ' + t[tg]));
            mv.append(document.createTextNode('←'));
            who.forEach((v) => mv.append(dot(v)));
            mv.title = (tg === 'skip' ? 'スキップ' : pname(tg)) + ' に入れた人: ' + who.map(pname).join('、');
            vs.append(mv);
          }
          line('投票', vs);
        }
        if (m.memo) line('メモ', el('span', '', m.memo));
      }
      const acts = el('div', 'mactions');
      const see = el('button', 'btn small', '盤面を見る');
      see.type = 'button';
      see.disabled = i === state.cur;
      see.addEventListener('click', () => switchRound(i));
      const edit = el('button', 'btn small' + (m ? '' : ' accent'), m ? '直す' : '会議を記録');
      edit.type = 'button';
      edit.addEventListener('click', () => openMeeting(i));
      acts.append(see);
      if (!past) acts.append(edit);
      card.append(acts);
      box.append(card);
    });
  }

  const dlgM = $('#dlg-meeting');
  let draft = null;
  function bodiesOnBoard(round) {
    const out = [];
    for (const it of round.items) if (it.t === 'body' && P(it.color) && !out.includes(it.color)) out.push(it.color);
    return out;
  }
  function openMeeting(ri) {
    closeEditor(true);
    const r = state.rounds[ri];
    const m = r.meeting
      ? JSON.parse(JSON.stringify(r.meeting))
      : { time: hms(new Date()), kind: '', caller: '', bodies: bodiesOnBoard(r), votes: {}, result: { type: '', target: '' }, memo: '' };
    if (!m.votes) m.votes = {};
    if (!m.result) m.result = { type: '', target: '' };
    if (!m.bodies) m.bodies = [];
    draft = { ri: ri, m: m, touched: !!(r.meeting && r.meeting.result && r.meeting.result.type) };
    renderMeetingForm();
    dlgM.showModal();
  }
  function chipFor(color, on, onClick, red) {
    const b = el('button', 'pchip' + (on ? ' on' : '') + (on && red ? ' red' : ''));
    b.type = 'button';
    b.append(dot(color));
    b.append(document.createTextNode(pname(color)));
    b.addEventListener('click', onClick);
    return b;
  }
  function segFor(options, value, onPick) {
    const s = el('div', 'seg');
    for (const o of options) {
      const b = el('button', value === o[0] ? 'on' : '', o[1]);
      b.type = 'button';
      b.addEventListener('click', () => onPick(o[0]));
      s.append(b);
    }
    return s;
  }
  function renderMeetingForm() {
    const ri = draft.ri, m = draft.m, n = ri + 1;
    const isLast = ri === state.rounds.length - 1;
    $('#mt-title').textContent = '会議' + n + ' の記録';
    $('#mt-sub').textContent = 'R' + n + ' のあと';
    $('#mt-delete').hidden = !state.rounds[ri].meeting;
    $('#mt-next').textContent = isLast ? '保存して次のラウンドへ' : '保存して R' + (n + 1) + ' を見る';
    const body = $('#mt-body');
    const keepScroll = body.scrollTop;
    body.innerHTML = '';
    const f = el('div', 'mf');
    const row = (label, ...nodes) => { f.append(el('div', 'lab', label)); const c = el('div'); c.style.display = 'grid'; c.style.gap = '6px'; nodes.forEach((x) => x && c.append(x)); f.append(c); };

    const tWrap = el('div', 'chips');
    const tIn = el('input');
    tIn.type = 'time'; tIn.step = '1'; tIn.value = m.time || '';
    tIn.addEventListener('input', () => { m.time = tIn.value; });
    const now = el('button', 'btn small ghost', 'いまの時刻');
    now.type = 'button';
    now.addEventListener('click', () => { m.time = hms(new Date()); tIn.value = m.time; });
    tWrap.append(tIn, now);
    row('時刻', tWrap);

    row('きっかけ', segFor([['button', '緊急ボタン'], ['report', '死体通報']], m.kind, (v) => { m.kind = m.kind === v ? '' : v; renderMeetingForm(); }));
    const atMeeting = state.players.filter((p) => !outBefore(p, n) && !m.bodies.includes(p.color));
    const callers = el('div', 'chips');
    atMeeting.forEach((p) => callers.append(chipFor(p.color, m.caller === p.color, () => { m.caller = m.caller === p.color ? '' : p.color; renderMeetingForm(); })));
    if (!atMeeting.length) callers.append(el('span', 'note', 'メンバーがいません'));
    let callNote = null;
    if (m.kind === 'button' && m.caller) {
      const r = state.rounds[ri];
      const already = r.meeting && r.meeting.kind === 'button' && r.meeting.caller === m.caller;
      const leftAfter = buttonsLeft(m.caller) - (already ? 0 : 1);
      callNote = el('div', 'note' + (leftAfter < 0 ? ' warn' : ''), leftAfter < 0
        ? pname(m.caller) + ' はもうボタンが残っていないはず（記録はそのまま保存できます）'
        : '保存すると ' + pname(m.caller) + ' のボタンを1回使ったことになります（残り ' + Math.max(0, leftAfter) + ' 回）');
    }
    row('呼んだ人', callers, callNote);

    const bodies = el('div', 'chips');
    const cands = state.players.filter((p) => !(p.life !== 'alive' && (p.lifeRound || 0) < n) || m.bodies.includes(p.color));
    cands.forEach((p) => bodies.append(chipFor(p.color, m.bodies.includes(p.color), () => {
      if (m.bodies.includes(p.color)) m.bodies = m.bodies.filter((c) => c !== p.color);
      else { m.bodies.push(p.color); delete m.votes[p.color]; if (m.caller === p.color) m.caller = ''; }
      renderMeetingForm();
    }, true)));
    const onBoard = bodiesOnBoard(state.rounds[ri]);
    row('死体', bodies, onBoard.length ? el('div', 'note', '盤面に置いた死体: ' + onBoard.map(pname).join('・')) : null);

    const votes = el('div', 'votes');
    const voters = state.players.filter((p) => !outBefore(p, n) && !m.bodies.includes(p.color));
    for (const p of voters) {
      const vr = el('div', 'vrow');
      const vn = el('span', 'vn');
      vn.append(dot(p.color), document.createTextNode(pname(p.color)));
      vr.append(vn, document.createTextNode('→'));
      const sel = el('select');
      const opt = (val, label) => { const o = el('option', '', label); o.value = val; sel.append(o); };
      opt('', '—');
      opt('skip', 'スキップ');
      for (const q of voters) opt(q.color, pname(q.color));
      sel.value = m.votes[p.color] || '';
      sel.addEventListener('change', () => {
        if (sel.value) m.votes[p.color] = sel.value; else delete m.votes[p.color];
        if (!draft.touched) { const a = autoResult(m.votes); if (a) m.result = a; }
        renderMeetingForm();
      });
      vr.append(sel);
      votes.append(vr);
    }
    const t = tally(m.votes);
    const tl = el('div', 'tallyline');
    const keys = Object.keys(t).sort((a, b) => t[b] - t[a]);
    const notVoted = voters.filter((p) => !m.votes[p.color]).length;
    if (keys.length) {
      tl.append(document.createTextNode('集計: '));
      keys.forEach((k, idx) => {
        if (idx) tl.append(document.createTextNode('・'));
        const b = el('b', '', (k === 'skip' ? 'スキップ' : pname(k)) + ' ' + t[k]);
        tl.append(b);
      });
      if (notVoted) tl.append(document.createTextNode('・未入力 ' + notVoted));
    } else tl.textContent = '投票は入れなくても保存できます（入れると結果が自動で入ります）';
    row('投票', voters.length ? votes : el('span', 'note', '投票できる人がいません'), tl);

    const res = m.result;
    const pickRes = (v) => {
      draft.touched = true;
      if (res.type === v) { res.type = ''; res.target = ''; } else { res.type = v; if (v !== 'eject') res.target = ''; }
      renderMeetingForm();
    };
    const resSeg = segFor([['eject', '追放'], ['skip', 'スキップ'], ['tie', '同数（追放なし）']], res.type, pickRes);
    let resTargets = null;
    if (res.type === 'eject') {
      resTargets = el('div', 'chips');
      voters.forEach((p) => resTargets.append(chipFor(p.color, res.target === p.color, () => { draft.touched = true; res.target = res.target === p.color ? '' : p.color; renderMeetingForm(); }, true)));
    }
    row('結果', resSeg, resTargets);

    const memo = el('textarea');
    memo.placeholder = '話の流れ・CO・だれが誰を白く言ったか など';
    memo.value = m.memo || '';
    memo.addEventListener('input', () => { m.memo = memo.value; });
    row('メモ', memo);

    body.append(f);
    body.scrollTop = keepScroll;
  }
  function unapplyMeeting(ri, old, next) {
    const n = ri + 1;
    const round = state.rounds[ri];
    for (const c of old.bodies || []) {
      if (next && next.bodies.includes(c)) continue;
      const p = P(c);
      if (p && p.life === 'dead' && p.lifeRound === n && !bodiesOnBoard(round).includes(c)) { p.life = 'alive'; p.lifeRound = null; }
    }
    const o = old.result || {};
    if (o.type === 'eject' && o.target) {
      const keep = next && next.result.type === 'eject' && next.result.target === o.target;
      const p = P(o.target);
      if (!keep && p && p.life === 'ejected' && p.lifeRound === n) { p.life = 'alive'; p.lifeRound = null; }
    }
  }
  function saveMeeting(goNext) {
    const ri = draft.ri, m = draft.m, n = ri + 1;
    const before = snap();
    const r = state.rounds[ri];
    if (r.meeting) unapplyMeeting(ri, r.meeting, m);
    for (const c of m.bodies) { const p = P(c); if (p && p.life === 'alive') { p.life = 'dead'; p.lifeRound = n; } }
    if (m.result.type === 'eject' && m.result.target) { const p = P(m.result.target); if (p) { p.life = 'ejected'; p.lifeRound = n; } }
    for (const k of Object.keys(m.votes)) if (!m.votes[k]) delete m.votes[k];
    if (m.kind === 'button' && m.caller) {
      const p = P(m.caller);
      const already = r.meeting && r.meeting.kind === 'button' && r.meeting.caller === m.caller;
      if (p && !already && (p.btnAdj | 0) > 0) p.btnAdj = (p.btnAdj | 0) - 1;
    }
    r.meeting = m;
    if (goNext) {
      if (ri === state.rounds.length - 1) state.rounds.push(newRound());
      state.cur = ri + 1;
      selected = null;
    }
    dlgM.close();
    draft = null;
    commit(before);
    toast('会議' + n + ' を記録しました' + (goNext ? '。R' + (n + 1) + ' の盤面です' : ''));
  }
  $('#mt-save').addEventListener('click', () => saveMeeting(false));
  $('#mt-next').addEventListener('click', () => saveMeeting(true));
  $('#mt-delete').addEventListener('click', () => {
    const ri = draft.ri;
    const r = state.rounds[ri];
    if (!r.meeting || !confirm('会議' + (ri + 1) + ' の記録を消しますか？（盤面は残ります・↶ で戻せます）')) return;
    const before = snap();
    unapplyMeeting(ri, r.meeting, null);
    r.meeting = null;
    dlgM.close();
    draft = null;
    commit(before);
  });
  $('#btn-meeting').addEventListener('click', () => openMeeting(state.cur));
  document.querySelectorAll('dialog [data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

  const dlgMb = $('#dlg-members');
  function openMembers() {
    closeEditor(true);
    renderMembersDialog();
    dlgMb.showModal();
  }
  function renderMembersDialog() {
    const grid = $('#mb-colors');
    grid.innerHTML = '';
    for (const c of COLORS) {
      const on = !!P(c.id);
      const b = el('button', 'mbc' + (on ? ' on' : ''));
      b.type = 'button';
      b.append(crewIcon(c.hex, 34), el('span', '', c.name));
      b.addEventListener('click', () => {
        const before = snap();
        if (P(c.id)) state.players = state.players.filter((p) => p.color !== c.id);
        else {
          state.players.push({ color: c.id, name: '', life: 'alive', lifeRound: null, verdict: 0, mad: false, memo: '', btnAdj: 0 });
          state.players.sort((a, b2) => COLOR[a.color].i - COLOR[b2.color].i);
        }
        commit(before);
        renderMembersDialog();
      });
      grid.append(b);
    }
    const names = $('#mb-names');
    names.innerHTML = '';
    if (!state.players.length) names.append(el('span', 'note', '上で色を選ぶと、ここで名前を付けられます'));
    for (const p of state.players) {
      const row = el('label', 'mbn');
      row.append(dot(p.color));
      const inp = el('input');
      inp.type = 'text'; inp.maxLength = 16; inp.value = p.name || ''; inp.placeholder = COLOR[p.color].name;
      let before = null;
      inp.addEventListener('focus', () => { before = snap(); });
      inp.addEventListener('input', () => { p.name = inp.value.trim(); save(); renderUI(); requestDraw(); });
      inp.addEventListener('change', () => { if (before) commit(before, true); before = null; });
      row.append(inp);
      names.append(row);
    }
    $('#mb-bpp').value = state.buttonsPerPlayer;
    $('#mb-scale').value = state.tokenScale;
    $('#mb-names-on').checked = state.showNames;
    $('#mb-labels').checked = state.showLabels;
    $('#mb-vents').checked = state.showVents;
    $('#mb-ventlinks').checked = state.showVentLinks;
  }
  $('#mb-bpp').addEventListener('change', (e) => {
    const v = Math.max(0, Math.min(9, Math.round(+e.target.value || 0)));
    e.target.value = v;
    const before = snap();
    state.buttonsPerPlayer = v;
    commit(before);
  });
  $('#mb-scale').addEventListener('input', (e) => { state.tokenScale = +e.target.value; save(); requestDraw(); });
  const bindCheck = (id, key) => $(id).addEventListener('change', (e) => { state[key] = e.target.checked; save(); requestDraw(); });
  bindCheck('#mb-names-on', 'showNames');
  bindCheck('#mb-labels', 'showLabels');
  bindCheck('#mb-vents', 'showVents');
  bindCheck('#mb-ventlinks', 'showVentLinks');
  $('#btn-members').addEventListener('click', openMembers);

  let dbReady = null;
  function openDb() {
    if (dbReady) return dbReady;
    dbReady = new Promise((ok, ng) => {
      const timer = setTimeout(() => ng(new Error('timeout')), 4000);
      const q = indexedDB.open('amongus-board', 1);
      q.onupgradeneeded = () => { q.result.createObjectStore('games', { keyPath: 'id' }); };
      q.onsuccess = () => {
        clearTimeout(timer);
        q.result.onclose = () => { dbReady = null; };
        q.result.onversionchange = () => { q.result.close(); dbReady = null; };
        ok(q.result);
      };
      q.onerror = () => { clearTimeout(timer); ng(q.error); };
    });
    dbReady.catch(() => { dbReady = null; });
    return dbReady;
  }
  function withGames(mode, fn) {
    return openDb().then((db) => new Promise((ok, ng) => {
      const tx = db.transaction('games', mode);
      const q = fn(tx.objectStore('games'));
      tx.oncomplete = () => ok(q ? q.result : undefined);
      tx.onerror = tx.onabort = () => ng(tx.error);
    }));
  }
  const putGame = (g) => withGames('readwrite', (s) => s.put(g));
  const dropGames = (ids) => withGames('readwrite', (s) => { ids.forEach((id) => s.delete(id)); });
  async function listGames() {
    const all = await withGames('readonly', (s) => s.getAll());
    return all.filter((g) => g.id !== state.gameId).sort((a, b) => b.endedAt - a.endedAt);
  }
  async function trimGames() {
    const extra = (await listGames()).slice(state.keepGames).map((g) => g.id);
    if (extra.length) await dropGames(extra);
  }
  function hasContent() {
    return state.rounds.length > 1 || state.rounds.some((r) => r.items.length || r.meeting)
      || state.players.some((p) => p.life !== 'alive' || p.verdict || p.mad || p.memo || p.btnAdj);
  }
  function gameDate(t) {
    const d = new Date(t);
    return (d.getMonth() + 1) + '/' + d.getDate() + '（' + '日月火水木金土'[d.getDay()] + '）' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  let startingGame = false;
  async function startNewGame() {
    if (startingGame || past) return;
    closeEditor(true);
    const keep = hasContent();
    if (!confirm((keep ? '今の試合を「過去の試合」に残して、新しい試合を始めますか？' : '新しい試合を始めますか？') + '\nメンバーと名前はそのままです（↶ で戻せます）')) return;
    startingGame = true;
    let kept = false;
    try {
      if (keep) {
        const o = JSON.parse(snap());
        try {
          await putGame({ id: o.gameId, endedAt: Date.now(), players: o.players, rounds: o.rounds, bpp: o.bpp });
          kept = true;
        } catch (e) {
          if (!confirm('今の試合を残せませんでした。残さずに、新しい試合を始めますか？')) return;
        }
      }
      const before = snap();
      state.rounds = [newRound()];
      state.cur = 0;
      state.gameId = newGameId();
      for (const p of state.players) Object.assign(p, { life: 'alive', lifeRound: null, verdict: 0, mad: false, memo: '', btnAdj: 0 });
      selected = null;
      disarm();
      commit(before);
      toast(kept ? '新しい試合です。前の試合は「過去の試合」に残しました' : '新しい試合を始めました');
      if (kept) await trimGames().catch(() => {});
    } finally {
      startingGame = false;
    }
  }
  $('#btn-newgame').addEventListener('click', startNewGame);

  const dlgH = $('#dlg-history');
  const keepSel = $('#hs-keep');
  for (const n of KEEP_CHOICES) {
    const o = el('option', '', n + '試合');
    o.value = n;
    keepSel.append(o);
  }
  async function openHistory() {
    closeEditor(true);
    disarm();
    keepSel.value = state.keepGames;
    await renderHistory();
    if (!dlgH.open) dlgH.showModal();
  }
  async function renderHistory() {
    const box = $('#hs-list');
    let games;
    try { games = await listGames(); } catch (e) {
      box.innerHTML = '';
      $('#hs-count').textContent = '';
      box.append(el('div', 'empty', '過去の試合を読み込めませんでした。ページを開き直してください'));
      return;
    }
    box.innerHTML = '';
    $('#hs-count').textContent = games.length + '試合';
    if (!games.length) box.append(el('div', 'empty', 'まだありません。「新しい試合」を押すと、それまでの試合がここに残ります'));
    for (const g of games) {
      const nameOf = (c) => { const p = g.players.find((x) => x.color === c); return (p && p.name) || (COLOR[c] ? COLOR[c].name : c); };
      const card = el('div', 'mcard hcard' + (past && past.id === g.id ? ' cur' : ''));
      const h = el('h4');
      h.append(el('span', '', gameDate(g.endedAt)));
      h.append(el('span', 'r', 'R' + g.rounds.length + ' まで・会議の記録 ' + g.rounds.filter((r) => r.meeting).length + '回'));
      card.append(h);
      const ds = el('span', 'dots');
      for (const p of g.players) {
        const d = dot(p.color);
        d.title = nameOf(p.color) + '（' + LIFE_LABEL[p.life] + '）';
        if (p.life !== 'alive') d.classList.add('off');
        ds.append(d);
      }
      const line = (label, node) => { const d = el('div', 'mline'); d.append(el('b', '', label)); d.append(node); card.append(d); };
      if (g.players.length) line('メンバー', ds);
      for (const life of ['ejected', 'dead']) {
        const who = g.players.filter((p) => p.life === life).map((p) => nameOf(p.color));
        if (who.length) line(LIFE_LABEL[life], el('span', '', who.join('、')));
      }
      const acts = el('div', 'mactions');
      const see = el('button', 'btn small accent', '見る');
      see.type = 'button';
      see.addEventListener('click', () => { dlgH.close(); openPast(g); });
      const del = el('button', 'btn small ghost danger', '消す');
      del.type = 'button';
      del.addEventListener('click', async () => {
        if (!confirm(gameDate(g.endedAt) + ' の試合を消しますか？（元に戻せません）')) return;
        try { await dropGames([g.id]); } catch (e) { toast('消せませんでした'); return; }
        if (past && past.id === g.id) closePast();
        renderHistory();
      });
      acts.append(see, del);
      card.append(acts);
      box.append(card);
    }
  }
  keepSel.addEventListener('change', async () => {
    const n = +keepSel.value;
    try {
      const over = (await listGames()).length - n;
      if (over > 0 && !confirm('古いほうから ' + over + '試合が消えます。よいですか？（元に戻せません）')) { keepSel.value = state.keepGames; return; }
      state.keepGames = n;
      save();
      await trimGames();
      if (past && !(await listGames()).some((g) => g.id === past.id)) closePast();
    } catch (e) {
      keepSel.value = state.keepGames;
      toast('変えられませんでした');
    }
    renderHistory();
  });
  function sideTab() { return $('.stab.on').dataset.tab; }
  function showGame(g) {
    state.players = g.players;
    state.rounds = g.rounds;
    state.cur = g.cur;
    state.buttonsPerPlayer = g.buttonsPerPlayer;
    selected = null;
    document.body.classList.toggle('past', !!past);
    $('#past-bar').hidden = !past;
    $('#player-list').inert = !!past;
    renderUI();
    fitView();
  }
  function openPast(g) {
    closeEditor(true);
    setTool('move');
    if (!past) {
      saveNow();
      past = { tab: sideTab(), live: { players: state.players, rounds: state.rounds, cur: state.cur, buttonsPerPlayer: state.buttonsPerPlayer } };
    }
    past.id = g.id;
    past.endedAt = g.endedAt;
    $('#past-when').textContent = gameDate(g.endedAt) + ' に終わった試合';
    showGame({ players: g.players.filter((p) => COLOR[p.color]), rounds: g.rounds, cur: 0, buttonsPerPlayer: g.bpp });
    showSideTab('meetings');
  }
  function closePast() {
    if (!past) return;
    const p = past;
    past = null;
    showGame(p.live);
    showSideTab(p.tab);
    save();
  }
  $('#btn-history').addEventListener('click', openHistory);
  $('#past-list').addEventListener('click', openHistory);
  $('#past-back').addEventListener('click', closePast);

  function renderViewButtons() {
    const set = (id, on) => { $(id).classList.toggle('on', on); $(id).setAttribute('aria-pressed', String(on)); };
    set('#btn-cams', !!state.showCams);
    set('#btn-mapimg', useImg());
  }
  function toggleCams() { state.showCams = !state.showCams; save(); renderViewButtons(); requestDraw(); }
  function toggleMapMode() {
    if (!mapImg) { openMapImg(); return; }
    state.mapMode = state.mapMode === 'image' ? 'simple' : 'image';
    save(); renderViewButtons(); requestDraw();
  }
  function withMapStore(mode, fn) {
    return new Promise((ok, ng) => {
      const q = indexedDB.open('amongus-board-map', 1);
      q.onupgradeneeded = () => { q.result.createObjectStore('map'); };
      q.onerror = () => ng(q.error);
      q.onsuccess = () => {
        const tx = q.result.transaction('map', mode);
        const r = fn(tx.objectStore('map'));
        tx.oncomplete = () => { q.result.close(); ok(r.result); };
        tx.onerror = tx.onabort = () => { q.result.close(); ng(tx.error); };
      };
    });
  }
  async function loadMapImg() {
    try {
      const o = await withMapStore('readonly', (s) => s.get('airship'));
      if (o && o.blob && o.rect) mapImg = { img: await createImageBitmap(o.blob), blob: o.blob, rect: o.rect };
    } catch (e) { }
    renderViewButtons();
    requestDraw();
  }

  const dlgMi = $('#dlg-mapimg');
  const miCv = $('#mi-cv');
  const MI_MAX = 3000;
  const MI_PAD = 14;
  let mi = null;
  function openMapImg() {
    closeEditor(true);
    disarm();
    mi = mapImg ? { img: mapImg.img, blob: mapImg.blob, rect: Object.assign({}, mapImg.rect) } : null;
    $('#mi-dim').value = state.mapDim;
    dlgMi.showModal();
    renderMapImg();
  }
  function renderMapImg() {
    $('#mi-work').hidden = !mi;
    $('#mi-ok').disabled = !mi;
    $('#mi-drop').hidden = !mapImg;
    $('#mi-pick').textContent = mi ? 'ほかの画像を選ぶ' : '画像を選ぶ';
    if (mi) drawMapImg();
  }
  function miView() {
    const w = miCv.clientWidth || 600;
    const maxH = Math.max(220, window.innerHeight * 0.5);
    const s = Math.min((w - MI_PAD * 2) / mi.img.width, (maxH - MI_PAD * 2) / mi.img.height);
    return { w: w, h: Math.round(mi.img.height * s + MI_PAD * 2), s: s, x: (w - mi.img.width * s) / 2, y: MI_PAD };
  }
  function miCorners(t) {
    const r = mi.rect;
    return [[0, 0], [1, 0], [0, 1], [1, 1]].map((c) => ({ cx: c[0], cy: c[1], x: t.x + (r.x + r.w * c[0]) * t.s, y: t.y + (r.y + r.h * c[1]) * t.s }));
  }
  function drawMapImg() {
    if (!mi || !MAP) return;
    const t = miView(), d = window.devicePixelRatio || 1;
    miCv.style.height = t.h + 'px';
    miCv.width = Math.round(t.w * d); miCv.height = Math.round(t.h * d);
    const g = miCv.getContext('2d');
    g.setTransform(d, 0, 0, d, 0, 0);
    g.fillStyle = '#070b17';
    g.fillRect(0, 0, t.w, t.h);
    g.imageSmoothingQuality = 'high';
    g.drawImage(mi.img, t.x, t.y, mi.img.width * t.s, mi.img.height * t.s);
    g.fillStyle = 'rgba(7, 11, 23, ' + (1 - $('#mi-dim').value) + ')';
    g.fillRect(t.x, t.y, mi.img.width * t.s, mi.img.height * t.s);
    const b = MAP.bounds, r = mi.rect;
    const kx = r.w * t.s / (b.maxX - b.minX), ky = r.h * t.s / (b.maxY - b.minY);
    const line = new Path2D();
    line.addPath(MAP.floorPath, new DOMMatrix([kx, 0, 0, -ky, t.x + r.x * t.s - b.minX * kx, t.y + r.y * t.s + b.maxY * ky]));
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(0, 0, 0, 0.75)'; g.lineWidth = 4; g.stroke(line);
    g.strokeStyle = '#4dffb8'; g.lineWidth = 1.8; g.stroke(line);
    g.setLineDash([5, 5]);
    g.strokeStyle = 'rgba(255, 210, 63, 0.8)'; g.lineWidth = 1.5;
    g.strokeRect(t.x + r.x * t.s, t.y + r.y * t.s, r.w * t.s, r.h * t.s);
    g.setLineDash([]);
    for (const c of miCorners(t)) {
      g.beginPath(); g.arc(c.x, c.y, 9, 0, Math.PI * 2);
      g.fillStyle = '#ffd23f'; g.fill();
      g.lineWidth = 2; g.strokeStyle = '#1b1600'; g.stroke();
    }
  }
  async function takeMapImg(file) {
    if (!file || !/^image\//.test(file.type)) { toast('画像のファイルを選んでください'); return; }
    try {
      let img = await createImageBitmap(file);
      let blob = file;
      const s = Math.min(1, MI_MAX / Math.max(img.width, img.height));
      if (s < 1 || file.size > 8e6) {
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        const g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, 0, 0, c.width, c.height);
        blob = await new Promise((ok) => c.toBlob(ok, 'image/webp', 0.9));
        img = await createImageBitmap(blob);
      }
      mi = { img: img, blob: blob, rect: { x: 0, y: 0, w: img.width, h: img.height } };
      renderMapImg();
      miCv.focus({ preventScroll: true });
    } catch (e) { toast('この画像は読み込めませんでした'); }
  }
  let miDrag = null;
  const miPos = (e) => { const r = miCv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  miCv.addEventListener('pointerdown', (e) => {
    if (!mi || e.button !== 0 || miDrag) return;
    e.preventDefault();
    miCv.focus({ preventScroll: true });
    miCv.setPointerCapture(e.pointerId);
    const p = miPos(e), t = miView();
    const near = miCorners(t).map((c) => ({ c: c, d: Math.hypot(c.x - p.x, c.y - p.y) })).sort((a, b) => a.d - b.d)[0];
    miDrag = { id: e.pointerId, p: p, s: t.s, rect: Object.assign({}, mi.rect), c: near.d < 26 ? near.c : null };
  });
  miCv.addEventListener('pointermove', (e) => {
    if (!miDrag || e.pointerId !== miDrag.id) return;
    const p = miPos(e), o = miDrag.rect, c = miDrag.c;
    const dx = (p.x - miDrag.p.x) / miDrag.s, dy = (p.y - miDrag.p.y) / miDrag.s;
    const r = mi.rect;
    if (!c) { r.x = o.x + dx; r.y = o.y + dy; } else {
      const min = 0.15;
      const w = Math.max(mi.img.width * min, o.w + (c.cx ? dx : -dx)), h = Math.max(mi.img.height * min, o.h + (c.cy ? dy : -dy));
      r.x = c.cx ? o.x : o.x + o.w - w; r.y = c.cy ? o.y : o.y + o.h - h;
      r.w = w; r.h = h;
    }
    drawMapImg();
  });
  const miEnd = (e) => { if (miDrag && e.pointerId === miDrag.id) miDrag = null; };
  miCv.addEventListener('pointerup', miEnd);
  miCv.addEventListener('pointercancel', miEnd);
  miCv.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d || !mi) return;
    e.preventDefault();
    const step = (e.shiftKey ? 8 : 1) / miView().s;
    mi.rect.x += d[0] * step; mi.rect.y += d[1] * step;
    drawMapImg();
  });
  $('#mi-pick').addEventListener('click', () => $('#mi-file').click());
  $('#mi-file').addEventListener('change', (e) => { takeMapImg(e.target.files[0]); e.target.value = ''; });
  dlgMi.addEventListener('dragover', (e) => e.preventDefault());
  dlgMi.addEventListener('drop', (e) => { e.preventDefault(); takeMapImg(e.dataTransfer.files[0]); });
  document.addEventListener('paste', (e) => {
    if (!dlgMi.open) return;
    const f = [...(e.clipboardData ? e.clipboardData.files : [])].find((x) => /^image\//.test(x.type));
    if (f) { e.preventDefault(); takeMapImg(f); }
  });
  $('#mi-dim').addEventListener('input', drawMapImg);
  $('#mi-ok').addEventListener('click', async () => {
    if (!mi) return;
    const next = mi;
    try { await withMapStore('readwrite', (s) => s.put({ blob: next.blob, rect: next.rect }, 'airship')); }
    catch (e) { toast('画像を残せませんでした。今だけ使えます'); }
    mapImg = next;
    state.mapMode = 'image';
    state.mapDim = +$('#mi-dim').value;
    save();
    dlgMi.close();
    renderViewButtons();
    requestDraw();
  });
  $('#mi-drop').addEventListener('click', async () => {
    if (!confirm('読み込んだ画像を消しますか？（盤面のコマや線は残ります）')) return;
    try { await withMapStore('readwrite', (s) => s.delete('airship')); } catch (e) { toast('画像を消せませんでした'); return; }
    mapImg = null;
    state.mapMode = 'simple';
    save();
    dlgMi.close();
    renderViewButtons();
    requestDraw();
  });
  dlgMi.addEventListener('close', () => { mi = null; miDrag = null; });
  window.addEventListener('resize', () => { if (dlgMi.open) drawMapImg(); });
  $('#btn-cams').addEventListener('click', toggleCams);
  $('#btn-mapimg').addEventListener('click', toggleMapMode);
  $('#mb-mapimg').addEventListener('click', () => { dlgMb.close(); openMapImg(); });

  const dlgHelp = $('#dlg-help');
  const helpBody = $('#help-body');
  function openHelp() {
    closeEditor(true);
    disarm();
    document.querySelectorAll('.hi').forEach((h) => {
      const k = h.dataset.hi;
      h.replaceChildren(k === 'crew' ? crewIcon(hexOf('red'), 28) : k === 'body' ? bodyIcon(hexOf('red'), 28) : stampIcon(k, 28));
    });
    dlgHelp.showModal();
    helpBody.scrollTop = 0;
    helpBody.focus({ preventScroll: true });
  }
  document.querySelectorAll('[data-help]').forEach((b) => b.addEventListener('click', openHelp));
  document.querySelectorAll('[data-jump]').forEach((b) => b.addEventListener('click', () => {
    helpBody.scrollTop += document.getElementById(b.dataset.jump).getBoundingClientRect().top - helpBody.getBoundingClientRect().top - 8;
  }));

  function exportPng() {
    if (!MAP) return;
    closeEditor(true);
    const b = MAP.bounds;
    const w = 1800;
    const hb = Math.round(w * (b.maxY - b.minY) / (b.maxX - b.minX)) + 40;
    const head = 64;
    const c = document.createElement('canvas');
    c.width = w; c.height = hb + head;
    const g = c.getContext('2d');
    g.fillStyle = '#0d1325';
    g.fillRect(0, 0, w, head);
    const v2 = { scale: 1, ox: 0, oy: 0 };
    fitInto(v2, w, hb);
    g.save();
    g.translate(0, head);
    paintBoard(g, w, hb, v2, curRound(), false);
    g.restore();
    const now = past ? new Date(past.endedAt) : new Date();
    const r = curRound();
    g.fillStyle = '#ffffff';
    g.font = 'bold 26px ' + FONT;
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText('エアシップ　R' + (state.cur + 1), 24, head / 2);
    g.font = 'bold 20px ' + FONT;
    g.fillStyle = '#c8d2ea';
    const info = r.meeting ? '会議' + (state.cur + 1) + '：' + meetingOneLine(r.meeting) : '';
    g.fillText(info, 250, head / 2);
    g.textAlign = 'right';
    g.font = 'bold 22px ' + MONO;
    g.fillStyle = '#ffd23f';
    g.fillText(past ? gameDate(past.endedAt) : hms(now), w - 24, head / 2);
    c.toBlob((blob) => {
      if (!blob) { toast('画像を作れませんでした'); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      const ymd = now.getFullYear() + pad2(now.getMonth() + 1) + pad2(now.getDate()) + '-' + pad2(now.getHours()) + pad2(now.getMinutes()) + pad2(now.getSeconds());
      a.download = '盤面-R' + (state.cur + 1) + '-' + ymd + '.png';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      toast('画像を保存しました');
    }, 'image/png');
  }

  const clockEl = $('#clock');
  function tick() {
    clockEl.textContent = hms(new Date());
    setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
  }
  tick();

  function renderUI() {
    renderRounds();
    renderSummary();
    renderPlayers();
    renderTray();
    renderPalette();
    renderMeetings();
    updateUndo();
  }

  renderUI();
  renderViewButtons();
  fetch('airship.json?v=2')
    .then((r) => r.json())
    .then((m) => {
      MAP = m;
      MAP.floorPath = polyPath(m.floor);
      U = (m.bounds.maxX - m.bounds.minX) / 1000;
      resize();
      fitView();
      loadMapImg();
    })
    .catch(() => toast('地図を読み込めませんでした。ページを開き直してください'));
  if (!state.players.length) openMembers();

})();
