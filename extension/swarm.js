// Swarm Extension: wipes the page and lets a swarm of cursors rebuild it.
//
// How it works: the real page stays in place. Every element in <body> is made
// invisible with `visibility: hidden` (layout does not move), then each element
// is given back one by one while a cursor "builds" it. Text is typed out with
// the CSS Custom Highlight API (untyped characters are painted transparent), so
// fonts, wrapping and colours are always exactly the page's own. Nothing is
// drawn on the page except the cursors and their tool marks: no dock.
(() => {
  'use strict';
  if (window.__swarmExtension) { window.__swarmExtension.command('toggle'); return; }

  // ---------- constants ----------
  // Fully saturated colours, ordered so neighbours never look alike.
  const COLORS = ['#FF1744', '#2962FF', '#00E676', '#FF9100', '#D500F9', '#00B8D4', '#FFC400',
    '#F50057', '#00C853', '#651FFF', '#FF3D00', '#00BFA5', '#AA00FF', '#0091EA', '#64DD17',
    '#FF4081', '#304FFE', '#FF6D00', '#1DE9B6', '#C51162', '#2979FF'];
  const NAMES = ['Ava', 'Leo', 'Mia', 'Kai', 'Zoe', 'Noah', 'Ivy', 'Sam', 'Lena', 'Omar', 'Yara',
    'Theo', 'Nina', 'Ravi', 'Ella', 'Finn', 'Maya', 'Jude', 'Aria', 'Eli', 'Zara'];
  const BASE_AGENTS = 17;
  const MAX_AGENTS = 21;
  const SEL = '#0d99ff';      // selection blue
  const SKELETON_CHANCE = 0.5; // share of components that show loading skeletons first
  const MEASURE = '#f24822';  // spacing red
  const REPLACED = new Set(['IMG', 'SVG', 'VIDEO', 'CANVAS', 'IFRAME', 'PICTURE', 'INPUT', 'TEXTAREA',
    'SELECT', 'BUTTON', 'PROGRESS', 'METER', 'OBJECT', 'EMBED', 'HR', 'AUDIO']);
  const MEDIA = new Set(['IMG', 'VIDEO', 'CANVAS', 'PICTURE', 'IFRAME', 'OBJECT', 'EMBED', 'svg', 'SVG']);
  const WHOLE = new Set(['SVG', 'SELECT', 'PICTURE', 'OBJECT', 'VIDEO', 'AUDIO', 'MATH']);
  const SKIP = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT', 'TEMPLATE', 'HEAD', 'TITLE', 'BASE']);
  const ABORT = Symbol('abort');
  const hasChrome = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id;

  // ---------- state ----------
  let running = false;
  let phase = 'off';          // off | intro | build | done | leaving
  let gen = 0;                // bumps on stop/replay; cancels every pending tween
  let speed = 1;
  let tour = false;
  let host, root, world, veil;
  let styleEl, HL;
  let tasks = [], pending = [], agents = [];
  let tweens = new Set();
  let saved = new Map();      // el -> {prop: [value, priority]}
  let logoPoint = null;
  let mouse = null;
  let scrollTarget = null;
  let scrollLog = [];
  let lastFrame = 0, tickTimer = 0, spawnCooldown = 0;
  let nextName = 0;

  // ---------- small helpers ----------
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const vp2doc = (x, y) => ({ x: x + scrollX, y: y + scrollY });
  const alphaOf = (c) => {
    if (!c || c === 'transparent') return 0;
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return 1;
    const p = m[1].split(/[\s,\/]+/).filter(Boolean);
    return p.length >= 4 ? parseFloat(p[3]) : 1;
  };
  function mk(tag, cls, parent) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  }
  function badge(text, color) {
    if (!hasChrome) return;
    try { chrome.runtime.sendMessage({ type: 'badge', text, color }).catch(() => {}); } catch (e) { /* tab closing */ }
  }
  function speedBadge() { badge(speed + '×' + (tour ? '↓' : ''), '#0d99ff'); }

  function setStyle(el, prop, value) {
    let rec = saved.get(el);
    if (!rec) { rec = {}; saved.set(el, rec); }
    if (!(prop in rec)) rec[prop] = [el.style.getPropertyValue(prop), el.style.getPropertyPriority(prop)];
    el.style.setProperty(prop, value, 'important');
  }
  function restoreStyle(el, prop) {
    const rec = saved.get(el);
    if (!rec || !(prop in rec)) return;
    const [v, pr] = rec[prop];
    if (v) el.style.setProperty(prop, v, pr); else el.style.removeProperty(prop);
    delete rec[prop];
  }
  function restoreAllStyles() {
    for (const [el, rec] of saved) for (const prop of Object.keys(rec)) restoreStyle(el, prop);
    saved.clear();
  }

  // ---------- animation clock ----------
  function effSpeed() {
    // Busy screens get built a little faster so the swarm keeps up.
    const backlog = pending.length ? visiblePendingCount() : 0;
    return speed * (1 + Math.min(1.5, backlog / 40));
  }
  function tween(ms, fn) {
    const g = gen;
    return new Promise((resolve, reject) => {
      tweens.add({ g, start: performance.now(), dur: Math.max(1, ms / effSpeed()), fn, resolve, reject });
    });
  }
  const wait = (ms) => tween(ms, () => {});

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - (lastFrame || now)) / 1000);
    lastFrame = now;
    for (const tw of [...tweens]) {
      if (tw.g !== gen) { tweens.delete(tw); tw.reject(ABORT); continue; }
      const p = Math.min(1, (now - tw.start) / tw.dur);
      try { tw.fn(p); } catch (e) { /* element vanished mid-step */ }
      if (p >= 1) { tweens.delete(tw); tw.resolve(); }
    }
    if (scrollTarget != null) {
      const before = scrollY;
      const gap = scrollTarget - scrollY;
      let step = gap * Math.min(1, dt * 3.2);
      if (Math.abs(step) < 1.5) step = Math.sign(gap) * Math.min(1.5, Math.abs(gap));
      window.scrollTo(scrollX, scrollY + step);
      // Arrived, or the page will not scroll any further.
      if (Math.abs(scrollTarget - scrollY) < 2 || (dt > 0 && scrollY === before)) scrollTarget = null;
    }
    if (phase === 'done') flock(dt, now);
    world.style.transform = `translate(${-scrollX}px, ${-scrollY}px)`;
    for (const a of agents) a.node.style.transform = `translate(${a.x}px, ${a.y}px)`;
    requestAnimationFrame(frame);
  }

  // ---------- overlay (cursors and tool marks only) ----------
  const CSS_OVERLAY = `
    :host { all: initial; }
    .world { position: absolute; left: 0; top: 0; width: 0; height: 0; will-change: transform; }
    .veil { position: fixed; inset: 0; opacity: 0; pointer-events: none; }
    .agent { position: absolute; left: 0; top: 0; will-change: transform; }
    .agent svg { position: absolute; overflow: visible; }
    .agent .g { display: none; }
    .agent[data-mode="arrow"] .g-arrow, .agent[data-mode="cross"] .g-cross,
    .agent[data-mode="text"] .g-text { display: block; }
    .agent .name { position: absolute; left: 14px; top: 18px; padding: 2px 6px; border-radius: 4px;
      font: 600 11px/1.3 system-ui, -apple-system, "Segoe UI", sans-serif; color: #fff; white-space: nowrap;
      opacity: 0; transition: opacity .3s; }
    .agent.named .name { opacity: 1; }
    .agent .key { position: absolute; left: 16px; top: -4px; padding: 1px 5px; border-radius: 4px; background: #1e1e1e;
      color: #fff; font: 600 11px/1.4 system-ui, sans-serif; opacity: 0; transition: opacity .15s; }
    .agent.alt .key { opacity: 1; }
    .agent.pop { animation: pop .35s cubic-bezier(.2,1.6,.4,1) both; }
    @keyframes pop { from { scale: 0; } to { scale: 1; } }
    .sel { position: absolute; border: 1px solid ${SEL}; background: rgba(13,153,255,.06); box-sizing: border-box; }
    .size { position: absolute; padding: 1px 5px; border-radius: 3px; background: ${SEL}; color: #fff;
      font: 600 10px/1.4 system-ui, sans-serif; white-space: nowrap; transform: translateX(-50%); }
    .ghost { position: absolute; border: 1px solid ${SEL}; background: rgba(13,153,255,.08); box-sizing: border-box; }
    .caret { position: absolute; width: 2px; animation: blink 1s steps(1) infinite; }
    .caret.typing { animation: none; }
    @keyframes blink { 50% { opacity: 0; } }
    .measure { position: absolute; background: ${MEASURE}; }
    .mlabel { position: absolute; padding: 0 4px; border-radius: 2px; background: ${MEASURE}; color: #fff;
      font: 600 10px/1.5 system-ui, sans-serif; transform: translate(-50%, -50%); }
    .skel { position: absolute; box-sizing: border-box;
      background: linear-gradient(90deg, rgba(128,128,128,.13) 0%, rgba(128,128,128,.13) 30%, rgba(128,128,128,.30) 50%, rgba(128,128,128,.13) 70%, rgba(128,128,128,.13) 100%);
      background-size: 300% 100%; animation: shimmer 1.4s linear infinite, skin .3s ease-out backwards; }
    @keyframes shimmer { from { background-position: 100% 0; } to { background-position: 0% 0; } }
    @keyframes skin { from { opacity: 0; transform: scale(.97); } }
    .fade { transition: opacity .3s; opacity: 0 !important; }
  `;

  const GLYPHS = `
    <svg class="g g-arrow" width="22" height="22" style="left:-3px;top:-2px" viewBox="0 0 22 22">
      <path d="M3 2 L3 17.5 L7.3 13.6 L10.1 19.8 L12.9 18.6 L10.2 12.5 L16 12.3 Z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>
    </svg>
    <svg class="g g-cross" width="22" height="22" style="left:-11px;top:-11px" viewBox="0 0 22 22">
      <path d="M11 1v8M11 13v8M1 11h8M13 11h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    </svg>
    <svg class="g g-text" width="12" height="22" style="left:-6px;top:-11px" viewBox="0 0 12 22">
      <path d="M2 2h3c.6 0 1 .4 1 1v16c0 .6-.4 1-1 1H2M10 2H7c-.6 0-1 .4-1 1v16c0 .6.4 1 1 1h3M4 11h4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    </svg>
`;

  function buildOverlay() {
    host = document.createElement('swarm-extension');
    host.setAttribute('style', 'position:fixed!important;inset:0!important;z-index:2147483647!important;' +
      'pointer-events:none!important;visibility:visible!important;contain:strict!important;display:block!important;' +
      'opacity:1!important;transform:none!important;filter:none!important;margin:0!important;padding:0!important;');
    root = host.attachShadow({ mode: 'closed' });
    mk('style', '', root).textContent = CSS_OVERLAY;
    veil = mk('div', 'veil', root);
    world = mk('div', 'world', root);
    document.documentElement.appendChild(host);
  }

  // ---------- hiding and revealing the page ----------
  // Only elements that become build tasks are hidden (data-swh). Everything else
  // inherits, so wrappers, inline children and content the page adds later follow
  // their parent, and anything the page itself hides stays hidden.
  const CSS_PAGE = `
    html[data-swr-run] [data-swh] { visibility: hidden !important; }
    html[data-swr-run] [data-swr] { visibility: visible !important; }
    ::highlight(swr-untyped) { color: transparent; -webkit-text-fill-color: transparent; text-shadow: none; }
  `;
  const reveal = (el) => { el.removeAttribute('data-swh'); el.setAttribute('data-swr', ''); };

  function hideText(t) {
    if (t.ranges) return;
    t.ranges = [];
    for (const node of t.textNodes) {
      try {
        const r = new Range();
        r.setStart(node, 0); r.setEnd(node, node.length);
        HL.add(r);
        t.ranges.push({ node, r });
      } catch (e) { /* node gone */ }
    }
  }
  function showText(t) {
    if (!t.ranges) return;
    for (const { r } of t.ranges) HL.delete(r);
    t.ranges = [];
  }
  function revealTask(t, withText) {
    if (!t.el.isConnected) { t.revealed = true; return; }
    if (t.textNodes.length && !withText) hideText(t);
    reveal(t.el);
    t.revealed = true;
  }
  function finishTask(t) {
    revealTask(t, true);
    dropSkel(t);
    t.placed = true;
    showText(t);
    t.state = 'done';
  }

  // ---------- reading the page into build tasks ----------
  function directText(el) {
    for (let n = el.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3 && n.data.trim()) return true;
    }
    return false;
  }

  function visualKind(el, cs, tag) {
    if (el.shadowRoot) return 'drag';
    if (MEDIA.has(tag)) return 'media';
    if (REPLACED.has(tag)) return 'drag';
    const bg = alphaOf(cs.backgroundColor) > 0.02 || cs.backgroundImage !== 'none';
    if (bg) return cs.backgroundImage !== 'none' && alphaOf(cs.backgroundColor) < 0.02 ? 'media' : 'drag';
    if (cs.boxShadow !== 'none') return 'drag';
    const border = ['Top', 'Right', 'Bottom', 'Left'].some((s) =>
      parseFloat(cs['border' + s + 'Width']) > 0 && cs['border' + s + 'Style'] !== 'none' && alphaOf(cs['border' + s + 'Color']) > 0.02);
    if (border) return 'drag';
    const mask = cs.webkitMaskImage || cs.maskImage;
    if (mask && mask !== 'none') return 'drag';
    for (const pseudo of ['::before', '::after']) {
      const p = getComputedStyle(el, pseudo);
      if (p.content && p.content !== 'none' && p.content !== 'normal') return 'drag';
    }
    return null;
  }

  function collect() {
    tasks = []; pending = [];
    const taskOf = new Map();
    const claimed = new Set();
    const fixedOf = new Map();
    const body = document.body;
    if (!body) return;
    const all = body.getElementsByTagName('*');
    const list = Array.from(all);
    for (const el of list) {
      if (el === host || claimed.has(el)) continue;
      const tag = el.tagName.toUpperCase();
      if (SKIP.has(tag)) continue;
      const cs = getComputedStyle(el);
      const parent = el.parentElement;
      const fixed = cs.position === 'fixed' || cs.position === 'sticky' || !!fixedOf.get(parent);
      fixedOf.set(el, fixed);
      if (cs.display === 'none') continue;
      if (cs.visibility !== 'visible') continue; // hidden on the real page too: leave it hidden
      if (parseFloat(cs.opacity) === 0) continue;

      const r = el.getBoundingClientRect();
      const text = directText(el);
      const kind = visualKind(el, cs, tag);
      if (r.width < 1 || r.height < 1 || (!text && !kind)) continue;

      const t = {
        el, kind, text, tag, fixed,
        textNodes: [], children: [],
        parent: null, dupOf: null, priority: 0,
        state: 'todo', revealed: false, placed: false, ranges: null,
        opacity: parseFloat(cs.opacity) || 1,
        big: parseFloat(cs.fontSize) >= 26 || /^H[12]$/.test(tag),
        // Hairlines and specks just appear: no line drawing.
        tiny: !text && (r.width * r.height < 90 || r.width < 6 || r.height < 6),
        top: 0, bottom: 0, left: 0, right: 0,
      };
      // Whole-subtree pieces (svg, select...) appear in one go.
      if (WHOLE.has(tag) || el.shadowRoot) {
        for (const d of el.querySelectorAll('*')) claimed.add(d);
      }
      // A run of text: the element plus its plain inline children are typed as one.
      if (text) {
        const walk = (node) => {
          for (let n = node.firstChild; n; n = n.nextSibling) {
            if (n.nodeType === 3) { if (n.data.trim()) t.textNodes.push(n); continue; }
            if (n.nodeType !== 1 || n === host) continue;
            if (claimed.has(n)) continue;
            const ncs = getComputedStyle(n);
            if (ncs.display === 'inline' || n.tagName === 'BR' || n.tagName === 'WBR') {
              claimed.add(n);
              walk(n);
            }
          }
        };
        walk(el);
      }
      // Nearest task above this one: it must be on the canvas first.
      for (let p = parent; p && p !== body; p = p.parentElement) {
        const pt = taskOf.get(p);
        if (pt) { t.parent = pt; pt.children.push(t); break; }
      }
      // Repeated siblings (cards, nav links, rows) get Option-dragged from the one before.
      for (let s = el.previousElementSibling, i = 0; s && i < 4; s = s.previousElementSibling, i++) {
        const st = taskOf.get(s);
        if (!st || s.tagName !== el.tagName || s.className !== el.className) continue;
        const sr = s.getBoundingClientRect();
        if (Math.abs(sr.width - r.width) < r.width * 0.2 + 2 && Math.abs(sr.height - r.height) < r.height * 0.3 + 2) {
          t.dupOf = st;
        }
        break;
      }
      taskOf.set(el, t);
      tasks.push(t);
      el.setAttribute('data-swh', '');
    }
    measure();
    pending = tasks.slice();

    // The logo goes first.
    const logo = findLogo();
    if (logo) {
      const lr = logo.getBoundingClientRect();
      logoPoint = vp2doc(lr.left + lr.width / 2, lr.top + lr.height / 2);
      for (let p = logo; p && p !== body; p = p.parentElement) {
        const lt = taskOf.get(p);
        if (lt) { lt.priority = -1e7; break; }
      }
    } else {
      logoPoint = vp2doc(60, 50);
    }
  }

  function measure() {
    for (const t of tasks) {
      if (!t.el.isConnected) continue;
      const r = t.el.getBoundingClientRect();
      const ox = t.fixed ? 0 : scrollX, oy = t.fixed ? 0 : scrollY;
      t.left = r.left + ox; t.right = r.right + ox; t.top = r.top + oy; t.bottom = r.bottom + oy;
    }
  }

  function findLogo() {
    const q = ['header [class*="logo" i] img', 'header [class*="logo" i] svg', '[class*="logo" i] img', '[class*="logo" i] svg',
      'img[alt*="logo" i]', '[id*="logo" i]', '[class*="logo" i]', 'header a[href="/"] img', 'header a[href="/"] svg',
      'a[href="/"] img', 'a[href="/"] svg', 'header img', 'header svg', 'nav img', 'nav svg'];
    for (const s of q) {
      let els;
      try { els = document.querySelectorAll(s); } catch (e) { continue; }
      for (const el of els) {
        const r = el.getBoundingClientRect();
        if (r.width > 4 && r.height > 4 && r.top < innerHeight * 0.4 && r.bottom > 0 && r.width < innerWidth * 0.6) return el;
      }
    }
    return null;
  }

  // ---------- picking work ----------
  function inView(t, below) {
    const top = t.fixed ? t.top + scrollY : t.top;
    const bottom = t.fixed ? t.bottom + scrollY : t.bottom;
    const left = t.fixed ? t.left + scrollX : t.left;
    const right = t.fixed ? t.right + scrollX : t.right;
    return top < scrollY + innerHeight * (1 + below) && bottom > scrollY + 4 &&
      right > scrollX + 2 && left < scrollX + innerWidth - 2;
  }
  function visiblePendingCount() {
    let n = 0;
    for (const t of pending) if (inView(t, 0)) n++;
    return n;
  }
  // A piece waits for the box it sits in, unless that box is off screen.
  const ready = (t) => !t.parent || t.parent.placed || (t.parent.state === 'todo' && !inView(t.parent, 0.25));

  function pickTask(a) {
    let best = -1, score = Infinity;
    for (let i = 0; i < pending.length; i++) {
      const t = pending[i];
      if (!ready(t) || !inView(t, 0.25)) continue;
      if (t.dupOf && t.dupOf.state === 'busy') continue; // wait for the original
      if (t.notBefore && t.notBefore > performance.now()) continue; // skeleton still loading
      const top = t.fixed ? t.top : t.top - scrollY;
      const cx = (t.left + t.right) / 2, cy = (t.fixed ? t.top + scrollY : t.top);
      const s = t.priority + top + Math.hypot(cx - a.x, cy - a.y) * 0.25;
      if (s < score) { score = s; best = i; }
    }
    if (best < 0) return null;
    const t = pending[best];
    pending.splice(best, 1);
    return t;
  }

  // ---------- skeleton loaders ----------
  const fadeOut = (n) => { n.classList.add('fade'); setTimeout(() => n.remove(), 320); };

  function skelBox(x, y, w, h, radius, i) {
    const n = mk('div', 'skel', world);
    Object.assign(n.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px', borderRadius: radius || '4px' });
    // Shimmer phase follows x so neighbouring bars sweep as one; entrance is staggered.
    n.style.animationDelay = `${-((x % 600) / 600) * 1.4}s, ${Math.min(i, 24) * 28}ms`;
    return n;
  }

  // One bar per rendered line of a piece of text, sized to that line.
  function lineRects(t) {
    const lines = [];
    const r = document.createRange();
    for (const node of t.textNodes) {
      if (!node.isConnected) continue;
      try { r.selectNodeContents(node); } catch (e) { continue; }
      for (const q of r.getClientRects()) {
        if (q.width < 3 || q.height < 3) continue;
        const top = q.top + scrollY, bottom = q.bottom + scrollY, left = q.left + scrollX, right = q.right + scrollX;
        const line = lines.find((l) => Math.abs(l.top - top) < q.height * 0.5);
        if (line) { line.left = Math.min(line.left, left); line.right = Math.max(line.right, right); line.bottom = Math.max(line.bottom, bottom); }
        else lines.push({ top, bottom, left, right });
      }
    }
    return lines.sort((a, b) => a.top - b.top);
  }

  // A component just landed: show loading placeholders where its pieces will go.
  function addSkeletons(parent) {
    let i = 0;
    // Let the placeholders shimmer for a moment before anyone fills them in.
    const until = performance.now() + rnd(700, 1300) / speed;
    const visit = (task) => {
      for (const d of task.children) {
        let block = false;
        if (d.state === 'todo' && !d.fixed && !d.skel && d.el.isConnected && inView(d, 0.5)) {
          const r = d.el.getBoundingClientRect();
          if (d.kind && (d.kind === 'media' || r.width * r.height < 40000)) {
            // Images, pills, buttons, avatars: a block in their own shape.
            const radius = getComputedStyle(d.el).borderRadius;
            d.skel = { block: skelBox(r.left + scrollX, r.top + scrollY, r.width, r.height, radius === '0px' ? '4px' : radius, i++), bars: [] };
            block = true;
          } else if (!d.kind && d.textNodes.length) {
            const bars = lineRects(d).map((l) => {
              const h = Math.max(6, (l.bottom - l.top) * 0.62);
              const y = l.top + (l.bottom - l.top - h) / 2;
              return { el: skelBox(l.left, y, l.right - l.left, h, '4px', i++), top: l.top, bottom: l.bottom, left: l.left, right: l.right };
            });
            if (bars.length) d.skel = { block: null, bars };
          }
        }
        if (d.skel) d.notBefore = until + i * 40;
        if (!block) visit(d);
      }
    };
    visit(parent);
  }

  // While typing, finished lines lose their bar and the current bar shrinks behind the caret.
  function eatBars(t, c) {
    for (const b of t.skel.bars) {
      if (b.gone) continue;
      if (b.bottom <= c.y + 2) { b.gone = true; fadeOut(b.el); continue; }
      if (c.y + c.h * 0.5 >= b.top && c.y < b.bottom) {
        const nl = Math.max(b.left, c.x + 2);
        if (nl >= b.right - 2) { b.gone = true; b.el.remove(); continue; }
        b.el.style.left = nl + 'px';
        b.el.style.width = b.right - nl + 'px';
      }
    }
  }

  function dropSkelBlock(t) {
    if (t.skel && t.skel.block) { fadeOut(t.skel.block); t.skel.block = null; }
  }
  function dropSkel(t) {
    if (!t.skel) return;
    dropSkelBlock(t);
    for (const b of t.skel.bars) if (!b.gone) fadeOut(b.el);
    t.skel = null;
  }

  // ---------- agents ----------
  function makeAgent(x, y) {
    const color = COLORS[agents.length % COLORS.length];
    const node = mk('div', 'agent pop', world);
    node.dataset.mode = 'arrow';
    node.style.color = color;
    node.innerHTML = GLYPHS + `<div class="name"></div><div class="key">⌥ Option</div>`;
    const name = node.querySelector('.name');
    name.textContent = NAMES[nextName++ % NAMES.length];
    name.style.background = color;
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
    if (0.299 * r + 0.587 * g + 0.114 * b > 165) name.style.color = '#111';
    const a = { node, color, x, y, seed: Math.random(), angle: Math.random() * Math.PI * 2, task: null };
    agents.push(a);
    node.classList.add('named');
    setTimeout(() => node.classList.remove('named', 'pop'), 1800);
    return a;
  }
  const setMode = (a, m) => { a.node.dataset.mode = m; };

  async function moveTo(a, target, slow = 1) {
    const get = typeof target === 'function' ? target : () => target;
    const x0 = a.x, y0 = a.y;
    const p0 = get();
    const d = Math.hypot(p0.x - x0, p0.y - y0);
    if (d < 1) return;
    const dur = Math.min(950, 170 + Math.sqrt(d) * 17) * slow;
    const bend = rnd(-0.22, 0.22) * d;
    await tween(dur, (p) => {
      const q = get();
      const e = easeInOut(p);
      const len = Math.hypot(q.x - x0, q.y - y0) || 1;
      const mx = (x0 + q.x) / 2 - ((q.y - y0) / len) * bend;
      const my = (y0 + q.y) / 2 + ((q.x - x0) / len) * bend;
      a.x = (1 - e) * (1 - e) * x0 + 2 * (1 - e) * e * mx + e * e * q.x;
      a.y = (1 - e) * (1 - e) * y0 + 2 * (1 - e) * e * my + e * e * q.y;
    });
  }

  const rectOf = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height, vt: r.top };
  };

  async function agentLoop(a) {
    while (running && phase === 'build') {
      const t = pickTask(a);
      if (!t) { await idle(a); continue; }
      t.state = 'busy';
      a.task = t;
      try {
        if (!t.el.isConnected) { finishTask(t); continue; }
        await perform(a, t);
      } finally {
        if (t.state !== 'done' && gen === a.gen) finishTask(t);
        a.task = null;
        setMode(a, 'arrow');
        a.node.classList.remove('alt');
      }
    }
  }

  async function idle(a) {
    // Drift around the busy part of the screen.
    const busy = agents.filter((b) => b.task);
    const anchor = busy.length ? busy[Math.floor(Math.random() * busy.length)] : null;
    const target = anchor
      ? { x: anchor.x + rnd(-120, 120), y: anchor.y + rnd(-90, 90) }
      : vp2doc(rnd(0.2, 0.8) * innerWidth, rnd(0.25, 0.75) * innerHeight);
    await moveTo(a, target, 2.2);
    await wait(rnd(250, 700));
  }

  async function perform(a, t) {
    if (t.tiny && !t.textNodes.length) { await moveTo(a, () => center(t.el)); finishTask(t); return; }
    if (t.dupOf && t.dupOf.state === 'done' && t.dupOf.el.isConnected) {
      await doDuplicate(a, t);
    } else if (t.kind) {
      if (t.kind === 'media' && t.skel && t.skel.block) await doLoad(a, t);
      else await doDrag(a, t);
    }
    if (t.textNodes.length) await doType(a, t);
    finishTask(t);
  }

  const center = (el) => { const r = rectOf(el); return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; };

  // Box: drag a selection out with the crosshair, live size badge, then fill.
  async function doDrag(a, t) {
    const el = t.el;
    await moveTo(a, () => { const r = rectOf(el); return { x: r.x, y: r.y }; });
    setMode(a, 'cross');
    setStyle(el, 'opacity', '0');
    revealTask(t, false);
    const sel = mk('div', 'sel', world);
    const size = mk('div', 'size', world);
    const big = rectOf(el).h > innerHeight * 0.9;
    await tween(big ? 650 : clamp(300 + Math.sqrt(rectOf(el).w * rectOf(el).h) * 0.9, 380, 900), (p) => {
      const r = rectOf(el);
      const e = easeOut(p);
      // Very tall boxes: drag to the bottom of the screen, not off it.
      const h = Math.min(r.h, Math.max(8, innerHeight - 10 - r.vt)) * e;
      const w = r.w * e;
      Object.assign(sel.style, { left: r.x + 'px', top: r.y + 'px', width: w + 'px', height: h + 'px' });
      size.textContent = `${Math.round(r.w * e)} × ${Math.round(r.h * e)}`;
      Object.assign(size.style, { left: r.x + w / 2 + 'px', top: r.y + h + 6 + 'px' });
      a.x = r.x + w; a.y = r.y + h;
    });
    setMode(a, 'arrow');
    const r = rectOf(el);
    Object.assign(sel.style, { height: r.h + 'px' });
    dropSkelBlock(t);
    await tween(t.kind === 'media' ? 320 : 200, (p) => el.style.setProperty('opacity', String(t.opacity * p), 'important'));
    restoreStyle(el, 'opacity');
    t.placed = true;
    size.remove();
    fadeOut(sel);
    if (t.children.length && Math.random() < SKELETON_CHANCE) addSkeletons(t);
  }

  // An image that already has a skeleton: click it and it loads in place.
  async function doLoad(a, t) {
    const el = t.el;
    await moveTo(a, () => center(el));
    await wait(140);
    setStyle(el, 'opacity', '0');
    revealTask(t, false);
    const blk = t.skel && t.skel.block;
    await tween(380, (p) => {
      el.style.setProperty('opacity', String(t.opacity * p), 'important');
      if (blk) blk.style.opacity = String(1 - p);
    });
    restoreStyle(el, 'opacity');
    dropSkelBlock(t);
    t.placed = true;
  }

  // Repeated piece: Option-drag a copy of the one before into place, then retype it.
  async function doDuplicate(a, t) {
    const src = t.dupOf.el, el = t.el;
    await moveTo(a, () => center(src));
    a.node.classList.add('alt');
    await wait(160);
    const ghost = mk('div', 'ghost', world);
    const s0 = rectOf(src);
    const grabX = a.x - s0.x, grabY = a.y - s0.y;
    let line = null, lbl = null;
    await tween(clamp(250 + Math.hypot(rectOf(el).x - s0.x, rectOf(el).y - s0.y) * 0.8, 380, 900), (p) => {
      const s = rectOf(src), d = rectOf(el), e = easeInOut(p);
      const x = s.x + (d.x - s.x) * e, y = s.y + (d.y - s.y) * e;
      const w = s.w + (d.w - s.w) * e, h = s.h + (d.h - s.h) * e;
      Object.assign(ghost.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
      a.x = x + grabX; a.y = y + grabY;
      if (p > 0.6) {
        // Spacing to the original, like the red measure in a design tool.
        const vertical = d.y >= s.y + s.h - 1;
        const gap = vertical ? d.y - (s.y + s.h) : d.x - (s.x + s.w);
        if (gap > 0 && gap < 240) {
          if (!line) { line = mk('div', 'measure', world); lbl = mk('div', 'mlabel', world); }
          lbl.textContent = Math.round(gap);
          if (vertical) {
            const cx = Math.max(s.x, d.x) + Math.min(s.w, d.w) / 2;
            Object.assign(line.style, { left: cx + 'px', top: s.y + s.h + 'px', width: '1px', height: gap + 'px' });
            Object.assign(lbl.style, { left: cx + 'px', top: s.y + s.h + gap / 2 + 'px' });
          } else {
            const cy = Math.max(s.y, d.y) + Math.min(s.h, d.h) / 2;
            Object.assign(line.style, { left: s.x + s.w + 'px', top: cy + 'px', width: gap + 'px', height: '1px' });
            Object.assign(lbl.style, { left: s.x + s.w + gap / 2 + 'px', top: cy + 'px' });
          }
        }
      }
    });
    a.node.classList.remove('alt');
    // The copy lands with every box inside it; only the words need retyping.
    revealTask(t, false);
    t.placed = true;
    const drop = (task) => {
      for (const c of task.children) {
        const i = pending.indexOf(c);
        if (c.textNodes.length) {
          revealTask(c, false);
          c.placed = true;
          c.dupOf = null;
          c.kind = null;
          if (i >= 0) c.priority = -5e6;
        } else if (i >= 0) {
          pending.splice(i, 1);
          finishTask(c);
        }
        drop(c);
      }
    };
    drop(t);
    if (Math.random() < 0.7) addSkeletons(t);
    await wait(140);
    for (const n of [ghost, line, lbl]) if (n) { n.classList.add('fade'); setTimeout(() => n.remove(), 320); }
  }

  // Text: click in, then type it out with a caret.
  function caretAt(node, off) {
    const r = document.createRange();
    try {
      const len = node.length;
      off = Math.min(off, len);
      for (let j = off; j > 0 && j > off - 40; j--) {
        r.setStart(node, j - 1); r.setEnd(node, j);
        const rs = r.getClientRects();
        const q = rs[rs.length - 1];
        if (q && q.height) return { x: q.right + scrollX, y: q.top + scrollY, h: q.height };
      }
      if (len > 0) {
        r.setStart(node, 0); r.setEnd(node, 1);
        const q = r.getClientRects()[0];
        if (q && q.height) return { x: q.left + scrollX, y: q.top + scrollY, h: q.height };
      }
    } catch (e) { /* text changed */ }
    return null;
  }

  async function doType(a, t) {
    revealTask(t, false);
    hideText(t);
    t.placed = true;
    const items = t.ranges.filter((x) => x.node.isConnected);
    if (!items.length) return;
    const lens = items.map((x) => x.node.length);
    const total = lens.reduce((s, n) => s + n, 0);
    let start = caretAt(items[0].node, 0);
    if (start) await moveTo(a, () => (caretAt(items[0].node, 0) || start));
    setMode(a, 'text');
    const caret = mk('div', 'caret typing', world);
    caret.style.background = a.color;
    await wait(90);
    let shown = 0;
    // Short labels type letter by letter; long paragraphs go faster so nobody waits forever.
    const dur = clamp(total * 30, 260, t.big ? 1700 : 2600);
    await tween(dur, (p) => {
      const want = Math.floor(total * p);
      let left = want, ci = -1, co = 0;
      for (let i = 0; i < items.length; i++) {
        const { node, r } = items[i];
        const len = Math.min(lens[i], node.length);
        const k = Math.max(0, Math.min(len, left));
        left -= len;
        if (ci < 0 && (k < len || i === items.length - 1)) { ci = i; co = k; }
        if (want > shown || p === 1) {
          HL.delete(r);
          if (k < len) { try { r.setStart(node, k); HL.add(r); } catch (e) { /* text changed */ } }
        }
      }
      shown = want;
      const c = caretAt(items[ci].node, co);
      if (c && t.skel) eatBars(t, c);
      if (c) {
        Object.assign(caret.style, { left: c.x + 'px', top: c.y + 'px', height: c.h + 'px' });
        a.x += (c.x + 4 - a.x) * 0.35;
        a.y += (c.y + c.h * 0.55 - a.y) * 0.35;
      }
    });
    showText(t);
    dropSkel(t);
    caret.classList.remove('typing');
    await wait(260);
    caret.remove();
  }

  // ---------- the run ----------
  function tick() {
    if (!running) return;
    const now = performance.now();
    if (phase === 'build') {
      // Small pieces whose parent is on the canvas appear on their own.
      for (let i = pending.length - 1; i >= 0; i--) {
        const t = pending[i];
        if (t.tiny && ready(t) && !t.textNodes.length && !inView(t, 0)) { pending.splice(i, 1); finishTask(t); }
      }
      // More agents when there is a lot on screen, or when you scroll fast.
      scrollLog = scrollLog.filter((s) => now - s.t < 500);
      let v = 0;
      if (scrollLog.length > 1) v = Math.abs(scrollLog[scrollLog.length - 1].y - scrollLog[0].y) / 0.5;
      const want = clamp(BASE_AGENTS + Math.ceil(visiblePendingCount() / 8) + Math.min(8, Math.floor(v / 350)), BASE_AGENTS, MAX_AGENTS);
      if (agents.length < want && now > spawnCooldown) {
        spawnCooldown = now + 140;
        spawnFromEdge();
      }
      const busy = agents.some((x) => x.task);
      const atBottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
      const leftInView = pending.some((x) => inView(x, 0));
      if (tour && !leftInView && !atBottom && scrollTarget == null && agents.filter((x) => x.task).length < 2) {
        scrollTarget = Math.min(scrollY + innerHeight * 0.5, document.documentElement.scrollHeight - innerHeight);
      }
      if (!busy && !leftInView && atBottom) finish();
    }
    tickTimer = setTimeout(tick, 200);
  }

  function spawnFromEdge() {
    const side = Math.floor(Math.random() * 4);
    const x = side === 1 ? innerWidth + 20 : side === 3 ? -20 : rnd(0.1, 0.9) * innerWidth;
    const y = side === 0 ? -20 : side === 2 ? innerHeight + 20 : rnd(0.1, 0.9) * innerHeight;
    const p = vp2doc(x, y);
    const a = makeAgent(p.x, p.y);
    a.gen = gen;
    agentLoop(a).catch((e) => { if (e !== ABORT) console.error('[swarm]', e); });
  }

  function finish() {
    for (const t of pending) finishTask(t);
    pending = [];
    for (const t of tasks) if (t.state !== 'done') finishTask(t);
    phase = 'done';
    badge('✓', '#14ae5c');
    for (const a of agents) { setMode(a, 'arrow'); a.node.classList.remove('alt'); }
  }

  function flock(dt, now) {
    const m = mouse ? vp2doc(mouse.x, mouse.y) : vp2doc(innerWidth / 2, innerHeight / 2);
    agents.forEach((a, i) => {
      a.angle += dt * (0.4 + a.seed * 0.6);
      const r = 34 + (i % 6) * 13 + Math.sin(now / 700 + a.seed * 9) * 8;
      const tx = m.x + Math.cos(a.angle + i) * r;
      const ty = m.y + Math.sin(a.angle + i) * r;
      const k = Math.min(1, dt * (2 + a.seed * 2.5));
      a.x += (tx - a.x) * k;
      a.y += (ty - a.y) * k;
    });
  }

  async function intro(g) {
    const bodyBg = getComputedStyle(document.body).backgroundColor;
    const htmlBg = getComputedStyle(document.documentElement).backgroundColor;
    veil.style.background = alphaOf(bodyBg) > 0.5 ? bodyBg : alphaOf(htmlBg) > 0.5 ? htmlBg : '#fff';
    await tween(450, (p) => { veil.style.opacity = String(easeInOut(p)); });
    collect();
    document.documentElement.setAttribute('data-swr-run', '');
    await tween(300, (p) => { veil.style.opacity = String(1 - p); });
    if (g !== gen) return;
    phase = 'build';
    // The first agents gather around the logo, then fan out.
    for (let i = 0; i < BASE_AGENTS; i++) {
      const ang = (i / BASE_AGENTS) * Math.PI * 2 + rnd(-0.3, 0.3);
      const a = makeAgent(logoPoint.x + Math.cos(ang) * rnd(24, 70), logoPoint.y + Math.sin(ang) * rnd(18, 50));
      a.gen = gen;
      await wait(35);
    }
    await wait(450);
    for (const a of agents) agentLoop(a).catch((e) => { if (e !== ABORT) console.error('[swarm]', e); });
  }

  function onKey(e) {
    if (!running || e.ctrlKey || e.metaKey || e.altKey) return;
    const tg = e.target;
    if (tg && (tg.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName))) return;
    const k = e.key.toLowerCase();
    const handled = { escape: 1, t: 1, r: 1, g: 1, 1: 1, 2: 1, 3: 1 };
    if (!handled[k]) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (k === 'escape') command('stop');
    else if (k === 't') setSetting({ tour: !tour });
    else if (k === 'r') command('replay');
    else if (k === 'g') command('golive');
    else setSetting({ speed: Number(k) });
  }
  function setSetting(o) {
    if ('speed' in o) speed = o.speed;
    if ('tour' in o) tour = o.tour;
    if (phase === 'build' || phase === 'intro') speedBadge();
    if (hasChrome) chrome.storage.local.set(o);
  }
  const onMouse = (e) => { mouse = { x: e.clientX, y: e.clientY }; };
  const onScroll = () => { scrollLog.push({ t: performance.now(), y: scrollY }); };
  const onWheel = () => { scrollTarget = null; }; // your own scrolling wins over the tour
  let measureTimer = 0;
  const onResize = () => { clearTimeout(measureTimer); measureTimer = setTimeout(measure, 150); };

  async function start() {
    if (running) return;
    if (!document.body) return;
    running = true;
    phase = 'intro';
    gen++;
    const g = gen;
    if (hasChrome) {
      try {
        const s = await chrome.storage.local.get({ speed: 1, tour: false });
        speed = s.speed; tour = s.tour;
      } catch (e) { /* defaults */ }
    }
    speedBadge();
    buildOverlay();
    styleEl = document.createElement('style');
    styleEl.textContent = CSS_PAGE;
    document.documentElement.appendChild(styleEl);
    if (window.Highlight && CSS.highlights) {
      HL = new Highlight();
      CSS.highlights.set('swr-untyped', HL);
    } else {
      HL = { add() {}, delete() {} }; // very old Chrome: text appears without typing
    }
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('mousemove', onMouse, true);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchmove', onWheel, { passive: true });
    window.addEventListener('resize', onResize);
    lastFrame = 0;
    requestAnimationFrame(frame);
    tickTimer = setTimeout(tick, 200);
    measureLoop();
    try { await intro(g); } catch (e) { if (e !== ABORT) console.error('[swarm]', e); }
  }

  function measureLoop() {
    // Images load and fonts settle while we build: keep positions fresh.
    if (!running) return;
    measure();
    setTimeout(measureLoop, 1500);
  }

  function teardown() {
    gen++;
    for (const tw of tweens) tw.reject(ABORT);
    tweens.clear();
    clearTimeout(tickTimer);
    document.documentElement.removeAttribute('data-swr-run');
    for (const el of document.querySelectorAll('[data-swr],[data-swh]')) { el.removeAttribute('data-swr'); el.removeAttribute('data-swh'); }
    restoreAllStyles();
    try { CSS.highlights.delete('swr-untyped'); } catch (e) { /* old browser */ }
    styleEl?.remove();
    host?.remove();
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('mousemove', onMouse, true);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('wheel', onWheel);
    window.removeEventListener('touchmove', onWheel);
    window.removeEventListener('resize', onResize);
    tasks = []; pending = []; agents = [];
    scrollTarget = null; scrollLog = [];
    nextName = 0;
    running = false;
    phase = 'off';
  }

  function stop() { teardown(); badge(''); }

  async function goLive() {
    if (!running || phase === 'leaving') return;
    phase = 'leaving';
    const g = gen;
    const from = agents.map((a) => ({ a, x: a.x, y: a.y, ang: Math.atan2(a.y - (scrollY + innerHeight / 2), a.x - (scrollX + innerWidth / 2)) }));
    try {
      await tween(380, (p) => {
        for (const f of from) {
          f.a.x = f.x + Math.cos(f.ang) * 260 * easeInOut(p);
          f.a.y = f.y + Math.sin(f.ang) * 260 * easeInOut(p);
          f.a.node.style.opacity = String(1 - p);
        }
      });
    } catch (e) { return; }
    // Two tweens can finish in the same frame. Let the other cursors' pending steps run to
    // their next pause first, so none of them touches the page after it has been cleaned up.
    await new Promise((r) => setTimeout(r, 0));
    if (g === gen) stop();
  }

  function command(c) {
    if (c === 'toggle') return running ? stop() : start();
    if (c === 'stop') return stop();
    if (c === 'replay') { if (running) teardown(); return start(); }
    if (c === 'golive') return goLive();
  }

  if (hasChrome) {
    chrome.storage.onChanged.addListener((ch) => {
      if (ch.speed) speed = ch.speed.newValue;
      if (ch.tour) tour = !!ch.tour.newValue;
      if (running && (phase === 'build' || phase === 'intro') && (ch.speed || ch.tour)) speedBadge();
    });
  }

  window.__swarmExtension = {
    command,
    get state() { return { running, phase, agents: agents.length, pending: pending.length, tasks: tasks.length }; },
  };
  start();
})();
