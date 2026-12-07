// Goldberg's toy factory: a town-screen builder. One building a day; the contraptions you build link up into a
// single chain reaction that makes toys at the end of every day.
export {};

const app = document.querySelector<HTMLElement>('#app');
if (app === null) throw new Error('Missing #app in index.html');

// ---------------------------------------------------------------- resources
type Res = 'gold' | 'wood' | 'gears' | 'springs' | 'paint' | 'marbles';
const RES: { id: Res; icon: string; name: string }[] = [
  { id: 'gold', icon: '🪙', name: 'Gold' },
  { id: 'wood', icon: '🪵', name: 'Wood' },
  { id: 'gears', icon: '⚙️', name: 'Gears' },
  { id: 'springs', icon: '🌀', name: 'Springs' },
  { id: 'paint', icon: '🎨', name: 'Paint' },
  { id: 'marbles', icon: '🔮', name: 'Marbles' },
];
type Bag = Partial<Record<Res, number>>;

// ---------------------------------------------------------------- canvas
const PW = 1600;
const PH = 720;
const FLOOR = 470;

const shell = document.createElement('div');
shell.className = 'shell';
app.append(shell);

const stage = document.createElement('div');
stage.className = 'stage';
shell.append(stage);
const canvas = document.createElement('canvas');
stage.append(canvas);
const c2 = canvas.getContext('2d');
if (c2 === null) throw new Error('No 2D canvas');
const ctx: CanvasRenderingContext2D = c2;

const bar = document.createElement('div');
bar.className = 'bar';
shell.append(bar);

const overlay = document.createElement('div');
overlay.className = 'overlay hidden';
shell.append(overlay);

const toast = document.createElement('div');
toast.className = 'toast';
stage.append(toast);

let scale = 1;
function resize(): void {
  const barH = bar.offsetHeight || 120;
  const aw = window.innerWidth;
  const ah = window.innerHeight - barH;
  scale = Math.min(aw / PW, ah / PH);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(PW * scale * dpr);
  canvas.height = Math.round(PH * scale * dpr);
  canvas.style.width = `${PW * scale}px`;
  canvas.style.height = `${PH * scale}px`;
  ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
}
window.addEventListener('resize', resize);

// ---------------------------------------------------------------- helpers
const TAU = Math.PI * 2;
function rr(x: number, y: number, w: number, h: number, r: number, g: CanvasRenderingContext2D = ctx): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function circle(x: number, y: number, r: number, fill: string, g: CanvasRenderingContext2D = ctx): void {
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}
function line(pts: [number, number][], color: string, w: number, g: CanvasRenderingContext2D = ctx): void {
  g.strokeStyle = color;
  g.lineWidth = w;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
  g.stroke();
}
function gear(g: CanvasRenderingContext2D, x: number, y: number, r: number, teeth: number, a: number, color: string): void {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const rad = i % 2 === 0 ? r : r * 0.8;
    const a0 = (i / (teeth * 2)) * TAU;
    const a1 = ((i + 1) / (teeth * 2)) * TAU;
    g.lineTo(Math.cos(a0) * rad, Math.sin(a0) * rad);
    g.lineTo(Math.cos(a1) * rad, Math.sin(a1) * rad);
  }
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.beginPath();
  g.arc(0, 0, r * 0.35, 0, TAU);
  g.fill();
  g.fillStyle = color;
  g.beginPath();
  g.arc(0, 0, r * 0.15, 0, TAU);
  g.fill();
  g.restore();
}
function marble(x: number, y: number, r = 9, g: CanvasRenderingContext2D = ctx): void {
  const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  gr.addColorStop(0, '#fff');
  gr.addColorStop(0.3, '#7fd3ff');
  gr.addColorStop(1, '#1a5fb4');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}
function along(pts: [number, number][], p: number): [number, number] {
  const segs: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1] as [number, number];
    const b = pts[i] as [number, number];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push(d);
    total += d;
  }
  let want = Math.max(0, Math.min(1, p)) * total;
  for (let i = 0; i < segs.length; i++) {
    const d = segs[i] as number;
    if (want <= d || i === segs.length - 1) {
      const a = pts[i] as [number, number];
      const b = pts[i + 1] as [number, number];
      const k = d === 0 ? 0 : Math.min(1, want / d);
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    }
    want -= d;
  }
  return pts[0] as [number, number];
}
const ease = (p: number): number => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);

// ---------------------------------------------------------------- buildings
/** p: <0 idle, 0..1 the marble is in this piece now, >1 the run has gone past it */
type Draw = (g: CanvasRenderingContext2D, t: number, p: number) => void;
interface Def {
  id: string;
  name: string;
  desc: string;
  cost: Bag;
  req: string[];
  produce?: Bag;
  chain?: number;
  box: [number, number, number, number]; // x, y, w, h on the panorama
  path?: [number, number][];
  draw: Draw;
}

const hallLevel = (): number => (built.has('hall3') ? 3 : built.has('hall2') ? 2 : 1);

function drawHall(g: CanvasRenderingContext2D, t: number): void {
  const lvl = hallLevel();
  const baseY = FLOOR + 6;
  const x = 640;
  const w = 320;
  const floors = lvl + 1;
  const fh = 78;
  const top = baseY - floors * fh;
  // body
  g.fillStyle = lvl === 3 ? '#c94f4f' : lvl === 2 ? '#d7834f' : '#c8a46a';
  rr(x, top, w, baseY - top, 6, g);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,0.12)';
  for (let i = 1; i < floors; i++) g.fillRect(x, top + i * fh - 4, w, 6);
  // windows with toys
  for (let f = 0; f < floors - 1; f++) {
    for (let i = 0; i < 4; i++) {
      const wx = x + 22 + i * 75;
      const wy = top + f * fh + 18;
      g.fillStyle = '#ffe6a3';
      rr(wx, wy, 52, 44, 8, g);
      g.fill();
      g.fillStyle = '#7a4a2a';
      g.fillRect(wx + 24, wy, 4, 44);
      const k = (f * 4 + i) % 4;
      if (k === 0) circle(wx + 13, wy + 30, 8, '#e74c3c', g);
      if (k === 1) {
        g.fillStyle = '#8e5a2b';
        g.beginPath();
        g.arc(wx + 40, wy + 28, 9, 0, TAU);
        g.arc(wx + 34, wy + 19, 4, 0, TAU);
        g.arc(wx + 46, wy + 19, 4, 0, TAU);
        g.fill();
      }
      if (k === 2) {
        g.fillStyle = '#3498db';
        g.fillRect(wx + 6, wy + 22, 14, 14);
      }
      if (k === 3) {
        g.fillStyle = '#f1c40f';
        g.beginPath();
        g.moveTo(wx + 40, wy + 12);
        g.lineTo(wx + 47, wy + 36);
        g.lineTo(wx + 33, wy + 36);
        g.fill();
      }
    }
  }
  // door
  g.fillStyle = '#5b3420';
  rr(x + w / 2 - 34, baseY - 70, 68, 70, 30, g);
  g.fill();
  circle(x + w / 2 + 18, baseY - 34, 4, '#f1c40f', g);
  // roof
  g.fillStyle = '#4a2d6b';
  g.beginPath();
  g.moveTo(x - 20, top + 4);
  g.lineTo(x + w / 2, top - 70 - lvl * 10);
  g.lineTo(x + w + 20, top + 4);
  g.closePath();
  g.fill();
  // clock
  const cx = x + w / 2;
  const cy = top - 22 - lvl * 4;
  circle(cx, cy, 24, '#fff6dc', g);
  g.strokeStyle = '#3b2a1a';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(cx, cy);
  g.lineTo(cx + Math.cos(t * 0.5) * 16, cy + Math.sin(t * 0.5) * 16);
  g.moveTo(cx, cy);
  g.lineTo(cx + Math.cos(t * 0.04) * 10, cy + Math.sin(t * 0.04) * 10);
  g.stroke();
  // sign
  g.fillStyle = '#2d1b10';
  rr(x + 40, top - 4 + fh * (floors - 1) + 4, w - 80, 0, 0, g);
  g.fillStyle = '#f7d774';
  rr(x + 50, baseY - 104, w - 100, 26, 6, g);
  g.fill();
  g.fillStyle = '#5b2a10';
  g.font = '700 16px Georgia, serif';
  g.textAlign = 'center';
  g.fillText(lvl === 3 ? 'GRAND WORKSHOP' : lvl === 2 ? 'TOYMAKERS GUILD' : 'GOLDBERG & CO.', cx, baseY - 85);
  // flags
  if (lvl >= 2) {
    for (const fx of [x - 6, x + w + 6]) {
      line([[fx, top + 4], [fx, top - 60]], '#3b2a1a', 3, g);
      g.fillStyle = lvl === 3 ? '#f1c40f' : '#2ecc71';
      g.beginPath();
      g.moveTo(fx, top - 60);
      g.quadraticCurveTo(fx + 20, top - 56 + Math.sin(t * 4 + fx) * 4, fx + 34, top - 52);
      g.lineTo(fx, top - 42);
      g.fill();
    }
  }
}

const defs: Def[] = [
  {
    id: 'hall1',
    name: 'Goldberg & Co.',
    desc: 'The old toy shop the factory grew from. Brings in 500 gold a day.',
    cost: {},
    req: [],
    produce: { gold: 500 },
    box: [620, 200, 360, 280],
    draw: (g, t) => drawHall(g, t),
  },
  {
    id: 'hall2',
    name: 'Toymakers Guild',
    desc: 'A second storey of toymakers. The shop now brings in 1000 gold a day.',
    cost: { gold: 1500, wood: 5, paint: 3 },
    req: ['hall1', 'paint'],
    produce: { gold: 500 },
    box: [620, 130, 360, 350],
    draw: () => {},
  },
  {
    id: 'hall3',
    name: 'Grand Workshop',
    desc: 'The grandest toy shop in town. 2000 gold a day.',
    cost: { gold: 3000, gears: 5, springs: 5, paint: 5 },
    req: ['hall2', 'springs'],
    produce: { gold: 1000 },
    box: [620, 60, 360, 420],
    draw: () => {},
  },
  {
    id: 'saw',
    name: 'Whirling Sawmill',
    desc: 'A saw that never stops. 2 wood a day.',
    cost: { gold: 400 },
    req: [],
    produce: { wood: 2 },
    box: [990, 330, 160, 150],
    draw: (g, t) => {
      g.fillStyle = '#8b5a2b';
      g.fillRect(1000, 420, 140, 56);
      g.fillStyle = '#a0522d';
      for (let i = 0; i < 3; i++) {
        circle(1010 + i * 22, 455, 11, '#c68642', g);
        circle(1010 + i * 22, 455, 5, '#8b5a2b', g);
      }
      g.fillStyle = '#6d4c41';
      g.fillRect(1074, 400, 70, 22);
      gear(g, 1110, 392, 38, 24, t * 4, '#cfd8dc');
      circle(1110, 392, 6, '#455a64', g);
      // sawdust
      for (let i = 0; i < 5; i++) {
        const k = (t * 1.3 + i * 0.2) % 1;
        circle(1150 + k * 30, 400 + k * 60 + Math.sin(i) * 5, 2.5, 'rgba(245,222,179,0.9)', g);
      }
    },
  },
  {
    id: 'gears',
    name: 'Gear Works',
    desc: 'Cogs that turn cogs that turn cogs. 2 gears a day.',
    cost: { gold: 600, wood: 4 },
    req: ['saw'],
    produce: { gears: 2 },
    box: [410, 230, 210, 250],
    draw: (g, t) => {
      g.fillStyle = '#5d4037';
      rr(420, 250, 190, 226, 10, g);
      g.fill();
      gear(g, 470, 310, 42, 12, t, '#d4a017');
      gear(g, 548, 340, 34, 10, -t * 1.2 + 0.2, '#b0bec5');
      gear(g, 490, 400, 30, 9, -t * 1.33, '#cd7f32');
      gear(g, 566, 430, 24, 8, t * 1.66, '#d4a017');
      line([[420, 470], [610, 470]], '#3e2723', 8, g);
    },
  },
  {
    id: 'springs',
    name: 'Coil Tower',
    desc: 'A tower made of one very long spring. 2 springs a day.',
    cost: { gold: 800, wood: 3, gears: 3 },
    req: ['gears'],
    produce: { springs: 2 },
    box: [318, 190, 100, 290],
    draw: (g, t) => {
      const squash = 1 + Math.sin(t * 3) * 0.06;
      const h = 230 * squash;
      g.fillStyle = '#546e7a';
      g.fillRect(323, 460, 80, 16);
      g.strokeStyle = '#b0bec5';
      g.lineWidth = 6;
      g.beginPath();
      for (let i = 0; i <= 60; i++) {
        const k = i / 60;
        const y = 460 - k * h;
        const x = 363 + Math.sin(k * 14 * Math.PI) * 30;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
      g.fillStyle = '#e53935';
      rr(328, 460 - h - 18, 70, 20, 6, g);
      g.fill();
    },
  },
  {
    id: 'paint',
    name: 'Paint Vats',
    desc: 'Three bubbling vats in every colour a toy could want. 2 paint a day.',
    cost: { gold: 700, wood: 4 },
    req: ['saw'],
    produce: { paint: 2 },
    box: [1145, 400, 110, 80],
    draw: (g, t) => {
      const cols = ['#e53935', '#fdd835', '#1e88e5'];
      cols.forEach((col, i) => {
        const x = 1150 + i * 34;
        g.fillStyle = '#6d4c41';
        rr(x, 425, 30, 50, 5, g);
        g.fill();
        g.fillStyle = col;
        g.beginPath();
        g.ellipse(x + 15, 427, 14, 5, 0, 0, TAU);
        g.fill();
        const k = (t * 0.8 + i * 0.33) % 1;
        circle(x + 12 + i * 3, 425 - k * 22, 4 * (1 - k), col, g);
        g.fillStyle = col;
        g.fillRect(x + 6 + i * 6, 427, 4, 12 + Math.sin(t * 2 + i) * 5);
      });
    },
  },
  {
    id: 'fountain',
    name: 'Marble Fountain',
    desc: 'A tower that rains marbles. 3 marbles a day, and the start of the great machine.',
    cost: { gold: 1000, gears: 4 },
    req: ['gears'],
    produce: { marbles: 3 },
    chain: 0,
    box: [30, 110, 150, 400],
    path: [
      [105, 150],
      [105, 205],
      [150, 215],
    ],
    draw: (g, t, p) => {
      g.fillStyle = '#7e57c2';
      g.fillRect(70, 200, 70, 290);
      g.fillStyle = '#5e35b1';
      for (let i = 0; i < 6; i++) g.fillRect(70, 220 + i * 45, 70, 6);
      // hopper
      g.fillStyle = '#b39ddb';
      g.beginPath();
      g.moveTo(40, 120);
      g.lineTo(170, 120);
      g.lineTo(125, 200);
      g.lineTo(85, 200);
      g.closePath();
      g.fill();
      for (let i = 0; i < 9; i++) marble(60 + (i % 5) * 22 + (i > 4 ? 11 : 0), 128 - (i > 4 ? 14 : 0), 9, g);
      // spout
      g.fillStyle = '#4527a0';
      g.fillRect(100, 205, 55, 14);
      // little sparkle while it releases
      if (p >= 0 && p <= 1) circle(105, 160, 14 * (1 - p), 'rgba(255,255,255,0.6)', g);
      gear(g, 105, 330, 18, 8, t, '#d1c4e9');
    },
  },
  {
    id: 'ramp',
    name: 'Zig-Zag Ramp',
    desc: 'Six wooden switchbacks. The marble takes the long way down.',
    cost: { gold: 500, wood: 4, marbles: 2 },
    req: ['fountain'],
    chain: 1,
    box: [150, 200, 160, 430],
    path: [
      [150, 215],
      [292, 270],
      [172, 336],
      [292, 402],
      [172, 468],
      [292, 534],
      [310, 616],
    ],
    draw: (g) => {
      const segs: [number, number, number, number][] = [
        [150, 225, 292, 280],
        [292, 280, 172, 346],
        [172, 346, 292, 412],
        [292, 412, 172, 478],
        [172, 478, 292, 544],
      ];
      for (const [a, b, c, d] of segs) {
        line([[a, b], [c, d]], '#8d6e63', 10, g);
        line([[a, b - 8], [c, d - 8]], '#5d4037', 3, g);
      }
      line([[292, 544], [312, 628]], '#8d6e63', 10, g);
      for (const y of [280, 346, 412, 478, 544]) line([[232, y - 30], [232, 640]], 'rgba(93,64,55,0.5)', 4, g);
    },
  },
  {
    id: 'domino',
    name: 'Domino Run',
    desc: 'Twelve painted dominoes, waiting for a nudge.',
    cost: { gold: 600, wood: 6, paint: 2 },
    req: ['ramp', 'paint'],
    chain: 2,
    box: [300, 560, 190, 90],
    path: [
      [310, 626],
      [490, 630],
    ],
    draw: (g, _t, p) => {
      const cols = ['#e53935', '#fdd835', '#43a047', '#1e88e5'];
      for (let i = 0; i < 12; i++) {
        const x = 320 + i * 14.5;
        const fallen = p > 1 ? 1 : p < 0 ? 0 : Math.max(0, Math.min(1, p * 13 - i));
        g.save();
        g.translate(x + 8, 640);
        g.rotate(fallen * 1.15);
        g.fillStyle = cols[i % 4] as string;
        rr(-8, -46, 9, 46, 2, g);
        g.fill();
        g.fillStyle = '#fff';
        circle(-3.5, -34, 1.8, '#fff', g);
        circle(-3.5, -14, 1.8, '#fff', g);
        g.restore();
      }
    },
  },
  {
    id: 'boot',
    name: 'Swinging Boot',
    desc: 'A spring-loaded boot on a pendulum. It kicks whatever arrives.',
    cost: { gold: 800, wood: 3, springs: 2 },
    req: ['domino', 'springs'],
    chain: 3,
    box: [490, 400, 110, 250],
    path: [
      [490, 632],
      [528, 634],
      [610, 636],
    ],
    draw: (g, t, p) => {
      line([[500, 410], [580, 410]], '#5d4037', 8, g);
      line([[510, 410], [505, 650]], '#5d4037', 6, g);
      let a = 0.5;
      if (p >= 0 && p <= 1) a = p < 0.45 ? 0.5 + p * 1.2 : 0.5 + 0.54 - (p - 0.45) * 4;
      else if (p > 1) a = Math.sin(t * 2) * 0.15;
      a = Math.max(-0.9, a);
      g.save();
      g.translate(545, 412);
      g.rotate(a);
      line([[0, 0], [0, 190]], '#795548', 4, g);
      g.fillStyle = '#4e342e';
      rr(-14, 180, 28, 30, 4, g);
      g.fill();
      rr(-14, 198, 46, 16, 6, g);
      g.fill();
      g.fillStyle = '#ffcc80';
      g.fillRect(-14, 176, 28, 6);
      g.restore();
      circle(545, 412, 6, '#212121', g);
    },
  },
  {
    id: 'bellows',
    name: 'Bellows & Pinwheel',
    desc: 'The marble lands on the bellows; the puff spins a giant pinwheel.',
    cost: { gold: 900, gears: 3, paint: 2 },
    req: ['boot'],
    chain: 4,
    box: [600, 490, 170, 170],
    path: [
      [610, 636],
      [640, 620],
      [660, 640],
      [770, 634],
    ],
    draw: (g, t, p) => {
      const squeeze = p >= 0 && p <= 1 ? Math.sin(Math.min(1, p * 2) * Math.PI) : 0;
      g.fillStyle = '#8d6e63';
      g.beginPath();
      g.moveTo(612, 652);
      g.lineTo(680, 645 + squeeze * 4);
      g.lineTo(612, 630 + squeeze * 14);
      g.closePath();
      g.fill();
      g.fillStyle = '#a1887f';
      g.fillRect(608, 650, 76, 6);
      line([[680, 648], [696, 646]], '#455a64', 5, g);
      // puff
      if (squeeze > 0.1) {
        for (let i = 0; i < 4; i++) circle(705 + i * 10, 640 - i * 6, 6 * squeeze, 'rgba(255,255,255,0.7)', g);
      }
      // pinwheel
      line([[745, 660], [745, 540]], '#6d4c41', 5, g);
      const spin = p > 0 ? t * (p <= 1 ? 12 : 3) : t * 0.3;
      const cols = ['#e53935', '#fdd835', '#1e88e5', '#43a047'];
      for (let i = 0; i < 4; i++) {
        g.save();
        g.translate(745, 540);
        g.rotate(spin + (i * Math.PI) / 2);
        g.fillStyle = cols[i] as string;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(40, -6);
        g.lineTo(22, 22);
        g.closePath();
        g.fill();
        g.restore();
      }
      circle(745, 540, 5, '#fff', g);
    },
  },
  {
    id: 'catapult',
    name: 'Teapot Catapult',
    desc: 'A spoon on a spring, set off by the pinwheel. Launches the marble over the floor.',
    cost: { gold: 1200, gears: 3, springs: 3 },
    req: ['bellows'],
    chain: 5,
    box: [770, 500, 210, 170],
    path: (() => {
      const pts: [number, number][] = [[770, 634], [800, 640]];
      for (let i = 0; i <= 20; i++) {
        const k = i / 20;
        pts.push([800 + k * 170, 640 - Math.sin(k * Math.PI) * 170 - k * 26]);
      }
      return pts;
    })(),
    draw: (g, _t, p) => {
      g.fillStyle = '#6d4c41';
      g.fillRect(780, 646, 90, 14);
      let a = -0.15;
      if (p >= 0 && p <= 1) a = p < 0.12 ? -0.15 : -0.15 - Math.min(1, (p - 0.12) * 6) * 1.1;
      else if (p > 1) a = -0.5;
      g.save();
      g.translate(850, 646);
      g.rotate(a);
      line([[0, 0], [-56, 0]], '#bcaaa4', 6, g);
      g.fillStyle = '#cfd8dc';
      g.beginPath();
      g.ellipse(-60, -4, 12, 7, 0, 0, TAU);
      g.fill();
      g.restore();
      // teapot that watches
      g.fillStyle = '#ef9a9a';
      g.beginPath();
      g.ellipse(920, 640, 26, 20, 0, 0, TAU);
      g.fill();
      g.fillStyle = '#e57373';
      g.fillRect(908, 616, 24, 6);
      circle(920, 612, 5, '#e57373', g);
      line([[944, 636], [962, 620]], '#e57373', 6, g);
      g.strokeStyle = '#e57373';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(894, 640, 10, Math.PI * 0.5, Math.PI * 1.5);
      g.stroke();
      if (p >= 0 && p <= 1) for (let i = 0; i < 3; i++) circle(965 + i * 6, 610 - i * 10 - p * 20, 4, 'rgba(255,255,255,0.6)', g);
    },
  },
  {
    id: 'conveyor',
    name: 'Teddy Conveyor',
    desc: 'A belt of teddy bears that carries the marble along, waving.',
    cost: { gold: 1500, gears: 5, paint: 4 },
    req: ['catapult', 'hall2'],
    chain: 6,
    box: [960, 560, 260, 110],
    path: [
      [970, 588],
      [1210, 588],
      [1240, 640],
    ],
    draw: (g, t, p) => {
      const sp = p >= 0 && p <= 1 ? 120 : 20;
      g.fillStyle = '#37474f';
      rr(960, 598, 260, 26, 13, g);
      g.fill();
      for (let i = 0; i < 9; i++) gear(g, 975 + i * 29, 611, 10, 6, t * sp * 0.05, '#90a4ae');
      g.fillStyle = '#263238';
      g.fillRect(975, 624, 8, 40);
      g.fillRect(1195, 624, 8, 40);
      const off = (t * sp) % 60;
      for (let i = -1; i < 4; i++) {
        const x = 980 + i * 60 + off;
        if (x < 966 || x > 1205) continue;
        const wave = Math.sin(t * 6 + i) * 0.4;
        g.fillStyle = '#a1662f';
        g.beginPath();
        g.ellipse(x, 584, 11, 13, 0, 0, TAU);
        g.fill();
        circle(x, 566, 9, '#a1662f', g);
        circle(x - 7, 559, 4, '#a1662f', g);
        circle(x + 7, 559, 4, '#a1662f', g);
        circle(x, 569, 3.5, '#f5deb3', g);
        g.save();
        g.translate(x + 9, 580);
        g.rotate(-1.2 + wave);
        g.fillStyle = '#a1662f';
        g.fillRect(0, -3, 12, 6);
        g.restore();
        circle(x - 3, 564, 1.4, '#000', g);
        circle(x + 3, 564, 1.4, '#000', g);
      }
    },
  },
  {
    id: 'rocket',
    name: 'Rocket Elevator',
    desc: 'A firework rocket on a rail. Takes the marble right up to the rafters.',
    cost: { gold: 2000, gears: 6, springs: 4, marbles: 4 },
    req: ['conveyor'],
    chain: 7,
    box: [1220, 250, 90, 420],
    path: [
      [1240, 640],
      [1262, 630],
      [1262, 290],
      [1310, 268],
    ],
    draw: (g, t, p) => {
      line([[1245, 660], [1245, 260]], '#78909c', 5, g);
      line([[1285, 660], [1285, 260]], '#78909c', 5, g);
      for (let y = 280; y < 660; y += 40) line([[1245, y], [1285, y]], '#90a4ae', 3, g);
      let y = 640;
      if (p >= 0 && p <= 1) y = 640 - ease(Math.max(0, (p - 0.08) / 0.84)) * 360;
      else if (p > 1) y = 280;
      g.fillStyle = '#eceff1';
      rr(1250, y - 50, 30, 54, 10, g);
      g.fill();
      g.fillStyle = '#e53935';
      g.beginPath();
      g.moveTo(1250, y - 46);
      g.lineTo(1265, y - 74);
      g.lineTo(1280, y - 46);
      g.fill();
      g.fillRect(1244, y - 4, 10, 14);
      g.fillRect(1276, y - 4, 10, 14);
      circle(1265, y - 30, 7, '#4fc3f7', g);
      if (p >= 0 && p <= 1) {
        for (let i = 0; i < 6; i++) {
          const k = (t * 6 + i / 6) % 1;
          circle(1265 + Math.sin(i * 7) * 6, y + 12 + k * 40, 8 * (1 - k), k < 0.4 ? '#ffeb3b' : '#ff7043', g);
        }
      }
    },
  },
  {
    id: 'wrapper',
    name: 'Grand Gift Wrapper',
    desc: 'The crown of the factory. Every marble that reaches it comes out as a wrapped present.',
    cost: { gold: 4000, paint: 6, springs: 6, marbles: 6 },
    req: ['rocket', 'hall3'],
    chain: 8,
    box: [1300, 230, 290, 450],
    path: [
      [1310, 268],
      [1400, 300],
      [1440, 380],
      [1470, 470],
    ],
    draw: (g, t, p) => {
      // chute
      line([[1300, 262], [1410, 302]], '#8d6e63', 12, g);
      // machine
      g.fillStyle = '#2e7d32';
      rr(1380, 300, 160, 230, 18, g);
      g.fill();
      g.fillStyle = '#c62828';
      g.fillRect(1450, 300, 20, 230);
      g.fillRect(1380, 400, 160, 20);
      g.fillStyle = '#fdd835';
      g.beginPath();
      g.ellipse(1460, 296, 34, 16, -0.3, 0, TAU);
      g.ellipse(1460, 296, 34, 16, 0.3, 0, TAU);
      g.fill();
      gear(g, 1410, 470, 20, 9, t * (p >= 0 && p <= 1 ? 6 : 0.5), '#ffe082');
      gear(g, 1510, 345, 16, 8, -t * (p >= 0 && p <= 1 ? 6 : 0.5), '#ffe082');
      // lights
      for (let i = 0; i < 5; i++) {
        const on = Math.floor(t * 4 + i) % 2 === 0;
        circle(1395 + i * 32, 520, 6, on ? '#ffee58' : '#795548', g);
      }
      // output tray
      g.fillStyle = '#5d4037';
      g.beginPath();
      g.moveTo(1450, 530);
      g.lineTo(1585, 620);
      g.lineTo(1585, 640);
      g.lineTo(1440, 545);
      g.fill();
      if (p >= 0 && p <= 1) {
        const k = p;
        circle(1460, 330, 16 + Math.sin(t * 30) * 2, 'rgba(255,255,255,0.4)', g);
        if (k > 0.75) drawPresent(g, 1470 + (k - 0.75) * 400, 545 + (k - 0.75) * 270, 1, '#e53935');
      }
    },
  },
];
const defById = new Map(defs.map((d) => [d.id, d]));
const chainDefs = defs.filter((d) => d.chain !== undefined).sort((a, b) => (a.chain ?? 0) - (b.chain ?? 0));

function drawPresent(g: CanvasRenderingContext2D, x: number, y: number, s: number, col: string): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = col;
  g.fillRect(-14, -24, 28, 24);
  g.fillStyle = '#fff59d';
  g.fillRect(-3, -24, 6, 24);
  g.fillRect(-14, -14, 28, 5);
  g.beginPath();
  g.ellipse(-6, -27, 7, 4, -0.5, 0, TAU);
  g.ellipse(6, -27, 7, 4, 0.5, 0, TAU);
  g.fill();
  g.restore();
}

// ---------------------------------------------------------------- state
interface Save {
  day: number;
  res: Record<Res, number>;
  built: string[];
  builtToday: boolean;
  toys: number;
  done: number;
}
const START: Save = {
  day: 1,
  res: { gold: 2500, wood: 5, gears: 2, springs: 0, paint: 0, marbles: 0 },
  built: ['hall1'],
  builtToday: false,
  toys: 0,
  done: 0,
};
let save: Save = structuredClone(START);
try {
  const raw = localStorage.getItem('goldberg-factory');
  if (raw !== null) save = { ...structuredClone(START), ...(JSON.parse(raw) as Save) };
} catch {
  save = structuredClone(START);
}
let built = new Set(save.built);
const builtAt = new Map<string, number>();
function persist(): void {
  save.built = [...built];
  try {
    localStorage.setItem('goldberg-factory', JSON.stringify(save));
  } catch {
    /* no storage */
  }
}

function canAfford(cost: Bag): boolean {
  return (Object.keys(cost) as Res[]).every((k) => save.res[k] >= (cost[k] ?? 0));
}
function reqMet(d: Def): boolean {
  return d.req.every((r) => built.has(r));
}
type Status = 'built' | 'ok' | 'poor' | 'locked' | 'today';
function status(d: Def): Status {
  if (built.has(d.id)) return 'built';
  if (!reqMet(d)) return 'locked';
  if (!canAfford(d.cost)) return 'poor';
  if (save.builtToday) return 'today';
  return 'ok';
}
function income(): Record<Res, number> {
  const out: Record<Res, number> = { gold: 0, wood: 0, gears: 0, springs: 0, paint: 0, marbles: 0 };
  for (const id of built) {
    const p = defById.get(id)?.produce;
    if (p) for (const k of Object.keys(p) as Res[]) out[k] += p[k] ?? 0;
  }
  return out;
}
function chainLength(): number {
  let n = 0;
  for (const d of chainDefs) {
    if (!built.has(d.id)) break;
    n++;
  }
  return n;
}

// ---------------------------------------------------------------- sound
let actx: AudioContext | null = null;
function beep(freq: number, dur = 0.08, type: OscillatorType = 'square', vol = 0.06): void {
  try {
    actx ??= new AudioContext();
    void actx.resume();
    const t = actx.currentTime;
    const o = actx.createOscillator();
    const g = actx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(actx.destination);
    o.start(t);
    o.stop(t + dur);
  } catch {
    /* no audio */
  }
}
const hammer = (): void => {
  [0, 160, 320].forEach((ms) => setTimeout(() => beep(180 + Math.random() * 40, 0.06, 'square', 0.08), ms));
};
const fanfare = (): void => {
  [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.18, 'triangle', 0.08), i * 120));
};

// ---------------------------------------------------------------- the run
interface Run {
  idx: number; // which chain piece the marble is in
  p: number;
  falling: { x: number; y: number; vy: number; t: number } | null;
  forReal: boolean;
  made: number;
}
let run: Run | null = null;
let presents: { x: number; y: number; col: string; vy: number; vx: number; rest: boolean }[] = [];
const PIECE_TIME = 1.5;

function startRun(forReal: boolean): void {
  if (run !== null) return;
  if (!built.has('fountain')) {
    say(forReal ? '' : 'Nothing to set off yet. The machine starts with the Marble Fountain.');
    if (forReal) newDay();
    return;
  }
  run = { idx: 0, p: 0, falling: null, forReal, made: 0 };
  beep(880, 0.1, 'triangle');
  renderBar();
}

function stepRun(dt: number): void {
  if (run === null) return;
  if (run.falling !== null) {
    const f = run.falling;
    f.t += dt;
    f.vy += 1400 * dt;
    f.y += f.vy * dt;
    if (f.y > 690) {
      f.y = 690;
      f.vy *= -0.4;
      if (Math.abs(f.vy) < 60) {
        if (f.t > 1.6) finishRun();
      } else beep(300, 0.04, 'sine', 0.05);
    }
    return;
  }
  run.p += dt / PIECE_TIME;
  if (run.p >= 1) {
    const d = chainDefs[run.idx] as Def;
    if (run.idx > 0) run.made++;
    beep(500 + run.idx * 80, 0.06, 'triangle', 0.05);
    if (d.id === 'wrapper') {
      run.made = chainDefs.length;
      finishRun();
      return;
    }
    const next = chainDefs[run.idx + 1];
    if (next === undefined || !built.has(next.id)) {
      const end = (d.path as [number, number][])[(d.path as [number, number][]).length - 1] as [number, number];
      run.falling = { x: end[0], y: end[1], vy: -80, t: 0 };
      if (next !== undefined) say(`The marble drops off the end. Next in the chain: ${next.name}.`);
      return;
    }
    run.idx++;
    run.p = 0;
  }
}

function finishRun(): void {
  if (run === null) return;
  const r = run;
  run = null;
  if (r.forReal) {
    const toys = r.made;
    if (toys > 0) {
      const gold = toys * toys * 50;
      save.res.gold += gold;
      save.toys += toys;
      say(`The machine made ${toys} toy${toys === 1 ? '' : 's'}: +${gold} gold.`);
      const cols = ['#e53935', '#1e88e5', '#43a047', '#8e24aa', '#fb8c00'];
      for (let i = 0; i < toys; i++) {
        presents.push({
          x: 1460,
          y: 540,
          vx: 60 + Math.random() * 120,
          vy: -100 - Math.random() * 200,
          col: cols[i % cols.length] as string,
          rest: false,
        });
      }
      if (toys === chainDefs.length) {
        fanfare();
        if (save.done === 0) {
          save.done = save.day;
          persist();
          setTimeout(winScreen, 1500);
        }
      }
    }
    newDay();
  }
  renderBar();
}

const WEEKS = [
  { name: 'the Rubber Duck', bonus: { paint: 4 } as Bag },
  { name: 'the Tin Soldier', bonus: { gears: 4 } as Bag },
  { name: 'the Jack-in-the-Box', bonus: { springs: 4 } as Bag },
  { name: 'the Spinning Top', bonus: { wood: 6 } as Bag },
  { name: 'the Lost Marble', bonus: { marbles: 4 } as Bag },
  { name: 'the Golden Yo-yo', bonus: { gold: 2000 } as Bag },
];

function newDay(): void {
  save.day += 1;
  save.builtToday = false;
  const inc = income();
  for (const k of Object.keys(inc) as Res[]) save.res[k] += inc[k];
  if ((save.day - 1) % 7 === 0) {
    const w = WEEKS[Math.floor(Math.random() * WEEKS.length)] as (typeof WEEKS)[number];
    for (const k of Object.keys(w.bonus) as Res[]) save.res[k] += w.bonus[k] ?? 0;
    const what = (Object.keys(w.bonus) as Res[]).map((k) => `+${w.bonus[k]} ${k}`).join(', ');
    setTimeout(() => say(`Week ${weekOf()} is the Week of ${w.name}! ${what}.`), 2600);
  }
  persist();
  renderBar();
}
const weekOf = (): number => Math.floor((save.day - 1) / 7) + 1;
const dayOfWeek = (): number => ((save.day - 1) % 7) + 1;

// ---------------------------------------------------------------- toast
let toastTimer = 0;
function say(text: string): void {
  if (text === '') return;
  toast.textContent = text;
  toast.classList.add('show');
  toastTimer = 3.6;
}

// ---------------------------------------------------------------- scene
const snow = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), s: 0.5 + Math.random() }));

function drawScene(t: number): void {
  // wall
  const wall = ctx.createLinearGradient(0, 0, 0, FLOOR);
  wall.addColorStop(0, '#4a2a2a');
  wall.addColorStop(1, '#7a3f32');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, PW, FLOOR);
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 2;
  for (let y = 60; y < FLOOR; y += 26) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(PW, y);
    ctx.stroke();
    for (let x = ((y / 26) % 2) * 30; x < PW; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 26);
      ctx.stroke();
    }
  }
  // windows with snowy night
  for (const wx of [230, 1040]) {
    const ww = 300;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(wx, 330);
    ctx.lineTo(wx, 140);
    ctx.arc(wx + ww / 2, 140, ww / 2, Math.PI, 0);
    ctx.lineTo(wx + ww, 330);
    ctx.closePath();
    const sky = ctx.createLinearGradient(0, 0, 0, 330);
    sky.addColorStop(0, '#0c1445');
    sky.addColorStop(1, '#3b4b8f');
    ctx.fillStyle = sky;
    ctx.fill();
    ctx.clip();
    if (wx === 230) circle(wx + 210, 90, 26, '#fff8d6');
    ctx.fillStyle = '#e8eefc';
    ctx.beginPath();
    ctx.ellipse(wx + ww / 2, 340, ww * 0.7, 50, 0, 0, TAU);
    ctx.fill();
    for (const f of snow) {
      const y = ((f.y + t * 0.03 * f.s) % 1) * 340;
      const x = wx + ((f.x * ww + Math.sin(t + f.y * 10) * 8) % ww);
      circle(x, y, 2 * f.s, 'rgba(255,255,255,0.85)');
    }
    ctx.restore();
    ctx.strokeStyle = '#3e2723';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(wx, 330);
    ctx.lineTo(wx, 140);
    ctx.arc(wx + ww / 2, 140, ww / 2, Math.PI, 0);
    ctx.lineTo(wx + ww, 330);
    ctx.closePath();
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(wx + ww / 2, -10);
    ctx.lineTo(wx + ww / 2, 330);
    ctx.moveTo(wx, 220);
    ctx.lineTo(wx + ww, 220);
    ctx.stroke();
  }
  // beams
  ctx.fillStyle = '#3e2723';
  ctx.fillRect(0, 0, PW, 26);
  for (let x = 0; x < PW; x += 200) ctx.fillRect(x, 0, 18, FLOOR);
  // bunting
  for (let i = 0; i < 2; i++) {
    const y0 = 40 + i * 14;
    const cols = ['#e53935', '#fdd835', '#43a047', '#1e88e5'];
    for (let x = 0; x < PW; x += 36) {
      const sag = Math.sin(((x % 400) / 400) * Math.PI) * 30;
      ctx.fillStyle = cols[(x / 36 + i) % 4] as string;
      ctx.beginPath();
      ctx.moveTo(x + i * 18, y0 + sag);
      ctx.lineTo(x + 26 + i * 18, y0 + sag);
      ctx.lineTo(x + 13 + i * 18, y0 + sag + 22);
      ctx.fill();
    }
  }
  // floor
  const fl = ctx.createLinearGradient(0, FLOOR, 0, PH);
  fl.addColorStop(0, '#8a5a35');
  fl.addColorStop(1, '#b97d4b');
  ctx.fillStyle = fl;
  ctx.fillRect(0, FLOOR, PW, PH - FLOOR);
  ctx.strokeStyle = 'rgba(60,30,10,0.25)';
  ctx.lineWidth = 2;
  for (let i = -10; i <= 30; i++) {
    ctx.beginPath();
    ctx.moveTo(PW / 2 + i * 60, FLOOR);
    ctx.lineTo(PW / 2 + (i - 10) * 160 + 800, PH);
    ctx.stroke();
  }
  for (let y = FLOOR + 30; y < PH; y += 40 + (y - FLOOR) * 0.2) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(PW, y);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(0, FLOOR, PW, 8);
  // lamps
  for (const lx of [160, 600, 1000, 1440]) {
    line([[lx, 0], [lx, 70]], '#212121', 2);
    const glow = ctx.createRadialGradient(lx, 82, 0, lx, 82, 160);
    glow.addColorStop(0, 'rgba(255,220,140,0.35)');
    glow.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(lx - 160, 0, 320, 260);
    ctx.fillStyle = '#263238';
    ctx.beginPath();
    ctx.moveTo(lx - 18, 84);
    ctx.lineTo(lx + 18, 84);
    ctx.lineTo(lx + 8, 68);
    ctx.lineTo(lx - 8, 68);
    ctx.fill();
    circle(lx, 88, 7, '#ffe082');
  }
}

let hover: Def | null = null;

function drawBuildings(t: number, now: number): void {
  const order = ['hall1', 'gears', 'saw', 'springs', 'paint', 'fountain', 'ramp', 'domino', 'boot', 'bellows', 'catapult', 'conveyor', 'rocket', 'wrapper'];
  for (const id of order) {
    if (!built.has(id)) continue;
    const d = defById.get(id) as Def;
    let p = -1;
    if (run !== null && d.chain !== undefined) {
      if (d.chain < run.idx || (d.chain === run.idx && run.falling !== null)) p = 2;
      else if (d.chain === run.idx) p = run.p;
    }
    const born = builtAt.get(id);
    ctx.save();
    if (born !== undefined) {
      const k = Math.min(1, (now - born) / 900);
      const [bx, by, bw, bh] = d.box;
      const s = k < 1 ? 0.4 + 0.6 * (1 - Math.pow(1 - k, 3)) + Math.sin(k * Math.PI) * 0.08 : 1;
      ctx.translate(bx + bw / 2, by + bh);
      ctx.scale(s, s);
      ctx.translate(-(bx + bw / 2), -(by + bh));
      ctx.globalAlpha = Math.min(1, k * 2);
      if (k < 1) {
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * TAU;
          circle(bx + bw / 2 + Math.cos(a) * bw * 0.6 * k, by + bh - 10 + Math.sin(a) * 10, 18 * (1 - k), 'rgba(230,215,190,0.8)');
        }
      }
    }
    if (hover === d && run === null) {
      ctx.shadowColor = 'rgba(255,236,150,0.95)';
      ctx.shadowBlur = 24;
    }
    d.draw(ctx, t, p);
    ctx.restore();
  }
  // the marble
  if (run !== null) {
    if (run.falling !== null) {
      marble(run.falling.x, run.falling.y);
    } else {
      const d = chainDefs[run.idx] as Def;
      const pts = d.path as [number, number][];
      if (d.id === 'domino') {
        // the marble taps the first domino and stops; the push travels down the row
        const [x, y] = along([[310, 626], [326, 628]], Math.min(1, run.p * 6));
        marble(x, y);
      } else if (d.id === 'wrapper' && run.p > 0.5) {
        // swallowed
      } else {
        const [x, y] = along(pts, d.id === 'rocket' ? Math.min(1, run.p * 1.05) : run.p);
        marble(x, y);
      }
    }
  }
  // presents pile
  for (const pr of presents) drawPresent(ctx, pr.x, pr.y, 1, pr.col);
}

function stepPresents(dt: number): void {
  for (const pr of presents) {
    if (pr.rest) continue;
    pr.vy += 900 * dt;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    const floorY = 700 - (pr.x - 1460) * 0.05;
    if (pr.x > 1585) pr.x = 1585;
    if (pr.y > floorY) {
      pr.y = floorY;
      pr.vy *= -0.3;
      pr.vx *= 0.5;
      if (Math.abs(pr.vy) < 30) pr.rest = true;
    }
  }
  if (presents.length > 40) presents = presents.slice(-40);
}

// ---------------------------------------------------------------- input on the scene
function toPanorama(e: PointerEvent | MouseEvent): [number, number] {
  const r = canvas.getBoundingClientRect();
  return [((e.clientX - r.left) / r.width) * PW, ((e.clientY - r.top) / r.height) * PH];
}
function hitTest(x: number, y: number): Def | null {
  const hit = [...defs]
    .reverse()
    .filter((d) => (d.id === 'hall2' || d.id === 'hall3' ? false : built.has(d.id)))
    .find((d) => x >= d.box[0] && x <= d.box[0] + d.box[2] && y >= d.box[1] && y <= d.box[1] + d.box[3]);
  return hit ?? null;
}
canvas.addEventListener('pointermove', (e) => {
  const [x, y] = toPanorama(e);
  hover = hitTest(x, y);
  canvas.style.cursor = hover !== null ? 'pointer' : 'default';
  statusLine.textContent = hover !== null ? displayName(hover) : idleStatus();
});
canvas.addEventListener('pointerleave', () => {
  hover = null;
  statusLine.textContent = idleStatus();
});
canvas.addEventListener('click', (e) => {
  if (run !== null) return;
  const [x, y] = toPanorama(e);
  const d = hitTest(x, y);
  if (d !== null) showInfo(d);
});

function displayName(d: Def): string {
  if (d.id === 'hall1') return (defById.get(`hall${hallLevel()}`) as Def).name;
  return d.name;
}
function idleStatus(): string {
  const n = chainLength();
  if (n === 0) return 'Open the build menu and start the factory.';
  if (n === chainDefs.length) return 'The great machine is complete. End the day to make a full batch of toys.';
  return `The machine has ${n} of ${chainDefs.length} parts. Pull the lever to try it.`;
}

// ---------------------------------------------------------------- bottom bar
const statusLine = document.createElement('div');
statusLine.className = 'status';
function costHtml(cost: Bag, check = true): string {
  const parts = (Object.keys(cost) as Res[])
    .filter((k) => (cost[k] ?? 0) > 0)
    .map((k) => {
      const r = RES.find((x) => x.id === k);
      const short = check && save.res[k] < (cost[k] ?? 0);
      return `<span class="cost${short ? ' short' : ''}">${r?.icon ?? ''} ${cost[k]}</span>`;
    });
  return parts.length ? parts.join(' ') : '<span class="cost">free</span>';
}
function renderBar(): void {
  const inc = income();
  bar.innerHTML = '';
  const left = document.createElement('div');
  left.className = 'crest';
  left.innerHTML = `<div class="crest-name">Goldberg’s Toy Factory</div>
    <div class="day">Week ${weekOf()} · Day ${dayOfWeek()} <span class="muted">(day ${save.day})</span></div>`;
  const buttons = document.createElement('div');
  buttons.className = 'buttons';
  const mk = (label: string, title: string, fn: () => void, disabled = false): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = label;
    b.title = title;
    b.disabled = disabled;
    b.addEventListener('click', fn);
    buttons.append(b);
    return b;
  };
  const busy = run !== null;
  const build = mk('🔨<span>Build</span>', 'Open the build menu', showBuild, busy);
  if (!save.builtToday && defs.some((d) => status(d) === 'ok')) build.classList.add('glow');
  mk('🎚️<span>Pull lever</span>', 'Set the machine off, just to watch', () => startRun(false), busy);
  mk('⏳<span>End day</span>', 'Run the machine for toys, then start the next day', () => startRun(true), busy);
  const res = document.createElement('div');
  res.className = 'res';
  res.innerHTML = RES.map(
    (r) =>
      `<div class="r" title="${r.name}: +${inc[r.id]} a day"><span class="i">${r.icon}</span><b>${save.res[r.id]}</b>${
        inc[r.id] ? `<small>+${inc[r.id]}</small>` : ''
      }</div>`,
  ).join('');
  bar.append(left, buttons, res, statusLine);
  statusLine.textContent = idleStatus();
}

// ---------------------------------------------------------------- build menu
function thumb(d: Def): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const W = 220;
  const H = 130;
  c.width = W * 2;
  c.height = H * 2;
  const g = c.getContext('2d');
  if (g === null) return c;
  g.scale(2, 2);
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#6b3a2e');
  bg.addColorStop(1, '#a0683f');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  let [bx, by, bw, bh] = d.box;
  if (d.id === 'hall2' || d.id === 'hall3' || d.id === 'hall1') [bx, by, bw, bh] = [600, 80, 400, 400];
  const s = Math.min((W - 16) / bw, (H - 12) / bh);
  g.translate(W / 2, H - 6);
  g.scale(s, s);
  g.translate(-(bx + bw / 2), -(by + bh));
  if (d.id.startsWith('hall')) {
    const real = built;
    const lvl = Number(d.id.slice(4));
    built = new Set(['hall1', ...(lvl >= 2 ? ['hall2'] : []), ...(lvl >= 3 ? ['hall3'] : [])]);
    drawHall(g, 2);
    built = real;
  } else d.draw(g, 1.3, -1);
  return c;
}

function showBuild(): void {
  overlay.innerHTML = '';
  overlay.classList.remove('hidden');
  const panel = document.createElement('div');
  panel.className = 'panel build';
  const head = document.createElement('div');
  head.className = 'head';
  head.innerHTML = `<h2>Hall of Plans</h2><p>${
    save.builtToday ? 'Something was already built today. Come back tomorrow.' : 'One building a day. Choose wisely.'
  }</p>`;
  const close = document.createElement('button');
  close.className = 'x';
  close.type = 'button';
  close.textContent = '✕';
  close.addEventListener('click', hideOverlay);
  head.append(close);
  const grid = document.createElement('div');
  grid.className = 'grid';
  // show the next hall level only
  const list = defs.filter((d) => {
    if (d.id === 'hall1') return false;
    if (d.id === 'hall3' && !built.has('hall2')) return false;
    return true;
  });
  for (const d of list) {
    const st = status(d);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `card ${st}`;
    card.append(thumb(d));
    const label = document.createElement('div');
    label.className = 'label';
    const tag = { built: '✔ Built', ok: 'Can build', poor: 'Not enough', locked: 'Needs more first', today: 'Tomorrow' }[st];
    label.innerHTML = `<b>${d.name}</b><span class="tag">${tag}</span>`;
    card.append(label);
    card.addEventListener('click', () => showConfirm(d));
    grid.append(card);
  }
  panel.append(head, grid);
  overlay.append(panel);
}

function showConfirm(d: Def): void {
  const st = status(d);
  overlay.innerHTML = '';
  overlay.classList.remove('hidden');
  const panel = document.createElement('div');
  panel.className = 'panel confirm';
  const req = d.req.map((r) => `<li class="${built.has(r) ? 'met' : ''}">${(defById.get(r) as Def).name}</li>`).join('');
  const prod = d.produce ? `<p class="prod">Makes ${costHtml(d.produce, false)} a day.</p>` : '';
  const chain = d.chain !== undefined ? `<p class="prod">Part ${d.chain + 1} of ${chainDefs.length} of the great machine.</p>` : '';
  panel.innerHTML = `<h2>${d.name}</h2>`;
  panel.append(thumb(d));
  const body = document.createElement('div');
  body.innerHTML = `<p>${d.desc}</p>${prod}${chain}
    ${d.req.length ? `<p class="small">Needs:</p><ul class="reqs">${req}</ul>` : ''}
    <p class="costs">${costHtml(d.cost)}</p>`;
  panel.append(body);
  const row = document.createElement('div');
  row.className = 'row';
  const ok = document.createElement('button');
  ok.type = 'button';
  ok.className = 'ok';
  ok.textContent =
    st === 'built' ? 'Already built' : st === 'locked' ? 'Not yet' : st === 'poor' ? 'Not enough' : st === 'today' ? 'Built one today' : 'Build';
  ok.disabled = st !== 'ok';
  ok.addEventListener('click', () => doBuild(d));
  const back = document.createElement('button');
  back.type = 'button';
  back.textContent = 'Back';
  back.addEventListener('click', showBuild);
  row.append(back, ok);
  panel.append(row);
  overlay.append(panel);
}

function showInfo(d: Def): void {
  const shown = d.id === 'hall1' ? (defById.get(`hall${hallLevel()}`) as Def) : d;
  overlay.innerHTML = '';
  overlay.classList.remove('hidden');
  const panel = document.createElement('div');
  panel.className = 'panel confirm';
  panel.innerHTML = `<h2>${shown.name}</h2>`;
  panel.append(thumb(shown));
  const desc = d.id === 'hall1' ? `${shown.desc}` : d.desc;
  const body = document.createElement('div');
  body.innerHTML = `<p>${desc}</p>${d.chain !== undefined ? `<p class="prod">Part ${d.chain + 1} of ${chainDefs.length} of the great machine.</p>` : ''}`;
  panel.append(body);
  const row = document.createElement('div');
  row.className = 'row';
  const back = document.createElement('button');
  back.type = 'button';
  back.textContent = 'Close';
  back.addEventListener('click', hideOverlay);
  row.append(back);
  panel.append(row);
  overlay.append(panel);
}

function hideOverlay(): void {
  overlay.classList.add('hidden');
  overlay.innerHTML = '';
}
overlay.addEventListener('click', (e) => {
  if (e.target === overlay) hideOverlay();
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hideOverlay();
  if (overlay.classList.contains('hidden') && run === null) {
    if (e.key === 'b') showBuild();
    if (e.key === 'e') startRun(true);
  }
});

function doBuild(d: Def): void {
  if (status(d) !== 'ok') return;
  for (const k of Object.keys(d.cost) as Res[]) save.res[k] -= d.cost[k] ?? 0;
  built.add(d.id);
  save.builtToday = true;
  const target = d.id === 'hall2' || d.id === 'hall3' ? 'hall1' : d.id;
  builtAt.set(target, performance.now());
  hideOverlay();
  hammer();
  say(`${d.name} is built.`);
  persist();
  renderBar();
}

function winScreen(): void {
  overlay.innerHTML = '';
  overlay.classList.remove('hidden');
  const panel = document.createElement('div');
  panel.className = 'panel confirm win';
  panel.innerHTML = `<h2>The great machine works!</h2>
    <p>From the marble fountain to the gift wrapper, every part fired in turn. Goldberg’s Toy Factory was finished on
    <b>day ${save.done}</b>, with ${save.toys} toys made.</p>
    <p class="small">Keep ending days to stack up presents, or start a new factory.</p>`;
  const row = document.createElement('div');
  row.className = 'row';
  const again = document.createElement('button');
  again.type = 'button';
  again.textContent = 'New factory';
  again.addEventListener('click', () => {
    save = structuredClone(START);
    built = new Set(save.built);
    presents = [];
    persist();
    hideOverlay();
    renderBar();
  });
  const keep = document.createElement('button');
  keep.type = 'button';
  keep.className = 'ok';
  keep.textContent = 'Keep playing';
  keep.addEventListener('click', hideOverlay);
  row.append(again, keep);
  panel.append(row);
  overlay.append(panel);
}

// ---------------------------------------------------------------- loop
let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  stepRun(dt);
  stepPresents(dt);
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) toast.classList.remove('show');
  }
  ctx.clearRect(0, 0, PW, PH);
  drawScene(t);
  drawBuildings(t, now);
  requestAnimationFrame(frame);
}

renderBar();
resize();
requestAnimationFrame(frame);
if (save.day === 1 && built.size === 1) {
  setTimeout(
    () => say('Welcome to the factory. Build one thing a day, then link the contraptions into one great machine.'),
    600,
  );
}
// For checks and screenshots: ?demo builds everything.
if (new URLSearchParams(location.search).has('demo')) {
  built = new Set(defs.map((d) => d.id));
  renderBar();
}
