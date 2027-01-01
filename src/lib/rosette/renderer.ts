// Draws the figure: the threads the bodies leave, the bodies on them, and the rings that spread behind them. The look
// follows the shaders of planetary-rosettes b57fc13.
import type { BodyId } from './elements';
import { LOOKS, planetSize, type Rgb } from './looks';
import { moonAngle, type Vec2 } from './orbit';
import { loopBars, moonDistance, pathPoint, place, project, type PathPoint } from './radial';
import { ringsAt, type Ring } from './rings';
import { EVERYONE, START, reach, type Shown } from './steps';

export interface Renderer {
  /** Bodies in the picture. A new one draws its thread; one that is gone fades out. */
  show(shown: Shown): void;
  /** Moves the viewpoint: 1 is Earth, 0 is the Sun. */
  look(s: number): void;
  /** Starts or stops the drawing. It begins stopped. */
  run(on: boolean): void;
  destroy(): void;
}

/** One bar is one Earth year. Slower than the set, where the Moon would blur. */
const SECONDS_PER_BAR = 10;
const SECONDS_PER_THREAD = 3;
/** The longest step in time, so that nothing jumps after a pause. */
const MAX_STEP = 0.05;
const BACKGROUND = '#020308';

/** Bodies from back to front. */
const LAYERS: readonly BodyId[] = [
  'neptune', 'uranus', 'saturn', 'jupiter', 'mars', 'sun', 'mercury', 'venus', 'earth', 'moon',
];
/** Each thread is two strokes, one on top of the other, which together make its soft profile. Widths are in standard deviations. */
const STROKES = [{ width: 4, light: 0.15 }, { width: 1.9, light: 0.9 }];
/** The thinnest standard deviation in canvas pixels. */
const MIN_LINE = 0.7;
/** The light of a thread, against its planet. */
const THREAD_LIGHT = 0.12;

/** A thread is this much dimmer or brighter than usual where the body is fast or slow. */
const FAST = 0.5, SLOW = 3;
/** Steps of brightness from the fast parts to the slow ones. */
const SHADES = 10;
/** The least straight pieces a thread is made of. Mercury has 22 small loops in few years, and needs more to look round. */
const MIN_PIECES = 720, MERCURY_PIECES = 2048;
/** Pieces of a loop that are measured to find its usual speed. */
const SPEED_SAMPLES = 128;

/** Halvings of the picture that make the halo around the threads, and how much of each goes into the one above. */
const HALO_LEVELS = 4, HALO_SPREAD = 0.6, HALO_LIGHT = 0.7;

/** The light of a planet, and how far its glow reaches in sizes of the planet. */
const PLANET_LIGHT = 4, PLANET_REACH = 8;

const RING_COLOURS: Partial<Record<BodyId, Rgb>> = {
  venus: [1, 0.45, 0.07], mars: [1, 0.24, 0.015], jupiter: [0.06, 0.32, 1],
};
/** The circles of a ring, the distance between them and how far the first one runs, in halves of the picture's height. */
const RING_CIRCLES = 3, RING_GAP = 0.13, RING_RUN = 1.5;
const RING_LIGHT = 0.08;

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
function smoothstep(from: number, to: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** Turns light into a screen colour. The strongest light turns white. */
function css(colour: Rgb, light: number): string {
  const lit = colour.map(v => 1.35 * light * v), most = Math.max(...lit), white = 0.7 * smoothstep(2.5, 7, most);
  return `rgb(${lit.map(v => Math.round(255 * (1 - Math.exp(-mix(v, most, white))) ** (1 / 2.05))).join(',')})`;
}

/** Fills a circle with light that depends on the distance from its centre, from `inner` outwards. */
function fillGlow(
  g: CanvasRenderingContext2D, [x, y]: Vec2, inner: number, outer: number, steps: number, colourAt: (r: number) => string,
) {
  const glow = g.createRadialGradient(x, y, inner, x, y, outer);
  for (let i = 0; i <= steps; i++) glow.addColorStop(i / steps, colourAt(mix(inner, outer, i / steps)));
  g.fillStyle = glow;
  g.beginPath();
  g.arc(x, y, outer, 0, 2 * Math.PI);
  g.fill();
}

const shadeOf = (speed: number): number =>
  Math.round(Math.log(Math.max(FAST, Math.min(SLOW, speed)) / FAST) / Math.log(SLOW / FAST) * (SHADES - 1));

/** One closed loop of a body, evenly spaced in time. */
export function loop(id: BodyId): PathPoint[] {
  const bars = loopBars(id), n = Math.max(id === 'mercury' ? MERCURY_PIECES : MIN_PIECES, Math.ceil(bars * 72));
  return Array.from({ length: n + 1 }, (_, i) => pathPoint(id, i * bars / n));
}

/** How bright a thread is from this viewpoint. */
function threadFade(id: BodyId, s: number): number {
  if (id === 'sun') return s;
  if (id === 'earth') return 1 - s;
  // The Moon's circle goes with Earth, so it shows only near Earth's view. Its light is meant for 107 laps, and here is one.
  if (id === 'moon') return Math.max(0, 4 * s - 3) * 4;
  return 1;
}

/** The median length on screen of the pieces of a loop. All take the same time, so a shorter one is a slow part. */
function usualLength(id: BodyId, path: readonly PathPoint[], s: number): number {
  const lengths = Array.from({ length: SPEED_SAMPLES }, (_, i) => {
    const at = Math.floor(i * (path.length - 1) / SPEED_SAMPLES);
    const [x, y] = place(id, path[at], s), [nextX, nextY] = place(id, path[at + 1], s);
    return Math.hypot(nextX - x, nextY - y);
  });
  return lengths.sort((a, b) => a - b)[SPEED_SAMPLES / 2];
}

/** The canvas also carries the time as `data-bar`, and the figure around it the drawn viewpoint as `data-viewpoint`. */
export function createRenderer(canvas: HTMLCanvasElement, { still }: { still: boolean }): Renderer | null {
  const threads = document.createElement('canvas'), thread = document.createElement('canvas');
  /** The Moon's circle has a picture of its own, with Earth in the middle, because it moves with Earth. */
  const circle = document.createElement('canvas');
  const g = canvas.getContext('2d'), all = threads.getContext('2d'), one = thread.getContext('2d');
  const around = circle.getContext('2d');
  if (!g || !all || !one || !around) return null;
  const halo = Array.from({ length: HALO_LEVELS }, () => document.createElement('canvas').getContext('2d')!);

  const figure = canvas.closest('figure');
  const paths = new Map<BodyId, PathPoint[]>(LAYERS.filter(id => id !== 'moon').map(id => [id, loop(id)]));
  /** How visible each body and its thread are, how much of the thread is drawn, and the bar at which the body joined. */
  const bodies = new Map(EVERYONE.map(id => {
    const there = START.includes(id) ? 1 : 0;
    return [id, { level: there, thread: there, grown: there, joined: 0 }];
  }));

  let shown = START, target = 1, s = 1, zoom = 1 / reach(START, 1);
  let bar = 0, last = 0, request = 0, dirty = true;

  /** Canvas pixels to one of a frame 1080 high, and how much closer than that frame the view is. `k` is the scale of distances. */
  function closeness(k: number): [whole: number, close: number] {
    const whole = Math.min(canvas.width, canvas.height) / 1080;
    return [whole, Math.max(1, k / whole)];
  }

  /** Fits the canvas to the page. Done as a frame begins, so that a resize never shows an empty canvas. */
  function fit() {
    const { width, height } = canvas.getBoundingClientRect(), density = Math.min(2, devicePixelRatio || 1);
    const w = Math.round(width * density), h = Math.round(height * density);
    if (w === canvas.width && h === canvas.height) return;
    canvas.width = threads.width = thread.width = circle.width = w;
    canvas.height = threads.height = thread.height = circle.height = h;
    halo.forEach(({ canvas }, i) => {
      canvas.width = Math.ceil(w / 2 ** (i + 1));
      canvas.height = Math.ceil(h / 2 ** (i + 1));
    });
    dirty = true;
  }

  function step(dt: number) {
    if (!still) bar += dt / SECONDS_PER_BAR;
    const ease = (speed: number) => still ? 1 : (1 - Math.exp(-dt * 9)) * speed;

    if (Math.abs(target - s) > 0.0002) { s += (target - s) * ease(1); dirty = true; }
    /** One step from `from` towards `to`. */
    const fade = (from: number, to: number) => {
      if (Math.abs(to - from) <= 0.004) return to;
      dirty = true;
      return from + (to - from) * ease(0.6);
    };
    for (const [id, body] of bodies) {
      const joined = shown.includes(id);
      // The Sun shows itself as you move towards it, whether or not it has joined. Its thread does not.
      body.level = fade(body.level, joined ? 1 : id === 'sun' ? 1 - s : 0);
      body.thread = fade(body.thread, joined ? 1 : 0);
      if (joined && body.grown < 1) { body.grown = still ? 1 : Math.min(1, body.grown + dt / SECONDS_PER_THREAD); dirty = true; }
    }
    const fitted = 1 / reach(shown, s);
    if (Math.abs(fitted - zoom) > 1e-6) { zoom += (fitted - zoom) * ease(0.5); dirty = true; }
  }

  /**
   * The parts of a thread in the picture, by shade, in canvas pixels from the centre, or for the Moon from Earth. A thread
   * grows out of its body, from where it joined.
   */
  function shadesOf(id: BodyId, k: number): Path2D[] {
    const { grown, joined } = bodies.get(id)!, shades = Array.from({ length: SHADES }, () => new Path2D());
    const path = paths.get(id);
    if (!path) {
      const start = moonAngle(joined);
      shades[shadeOf(1)].arc(0, 0, moonDistance(s) * k, -start, -start - 2 * Math.PI * grown, true);
      return shades;
    }
    const n = path.length - 1, bars = loopBars(id), usual = usualLength(id, path, s);
    const start = Math.round(joined % bars / bars * n), count = Math.ceil(n * grown);
    let [x, y] = place(id, path[start % n], s), last = -1;
    for (let i = 1; i <= count; i++) {
      const [nextX, nextY] = place(id, path[(start + i) % n], s);
      const shade = shadeOf(usual / Math.max(1e-6, Math.hypot(nextX - x, nextY - y)));
      if (shade !== last) shades[shade].moveTo(x * k, -y * k);
      shades[shade].lineTo(nextX * k, -nextY * k);
      [x, y, last] = [nextX, nextY, shade];
    }
    return shades;
  }

  /**
   * Draws each thread by itself, in solid colours, and then adds it to the others. Seen from the Sun a thread goes over
   * the same line many times. Drawn straight onto the others, some browsers would add that up to white.
   */
  function drawThreads(all: CanvasRenderingContext2D, one: CanvasRenderingContext2D, ids: readonly BodyId[], k: number) {
    const { width, height } = threads, [whole, close] = closeness(k);
    all.globalCompositeOperation = 'screen';
    all.clearRect(0, 0, width, height);
    one.lineJoin = one.lineCap = 'round';
    for (const id of ids) {
      const { thread: level } = bodies.get(id)!, look = LOOKS[id], fade = threadFade(id, s);
      if (level < 0.01 || fade < 0.01) continue;
      one.setTransform(1, 0, 0, 1, 0, 0);
      one.clearRect(0, 0, width, height);
      one.translate(width / 2, height / 2);
      const shades = shadesOf(id, k), line = Math.max(MIN_LINE, look.line * whole * close ** 0.3);
      for (const stroke of STROKES) {
        one.lineWidth = stroke.width * line;
        // The slow parts last, so that they lie on top.
        shades.forEach((shade, i) => {
          const speed = FAST * (SLOW / FAST) ** (i / (SHADES - 1)), hot = smoothstep(FAST, SLOW, speed);
          const bright = look.gain * THREAD_LIGHT * speed * speed;
          const colour = look.cool.map((v, channel) => mix(v, look.hot[channel], hot)) as unknown as Rgb;
          one.strokeStyle = css(colour, bright / (1 + 0.4 * bright) * stroke.light * level * fade);
          one.stroke(shade);
        });
      }
      all.drawImage(thread, 0, 0);
    }
    addHalo(all);
  }

  /** Spreads the light of the threads: halves the picture again and again, then lays the small ones over the larger. */
  function addHalo(all: CanvasRenderingContext2D) {
    const lay = (onto: CanvasRenderingContext2D, from: HTMLCanvasElement, how: GlobalCompositeOperation, light: number) => {
      onto.globalCompositeOperation = how;
      onto.globalAlpha = light;
      onto.drawImage(from, 0, 0, onto.canvas.width, onto.canvas.height);
      onto.globalAlpha = 1;
    };
    halo.forEach((level, i) => lay(level, i ? halo[i - 1].canvas : all.canvas, 'copy', 1));
    for (let i = HALO_LEVELS - 1; i > 0; i--) lay(halo[i - 1], halo[i].canvas, 'lighter', HALO_SPREAD);
    lay(all, halo[0].canvas, 'screen', HALO_LIGHT);
  }

  /** Where a body is at one moment, in canvas pixels. */
  function onCanvas(id: BodyId, at: number, k: number): Vec2 {
    const [x, y] = project(id, at, s);
    return [canvas.width / 2 + x * k, canvas.height / 2 - y * k];
  }

  const joinedAt = () => Object.fromEntries([...bodies].map(([id, { joined }]) => [id, joined]));

  function drawRing(g: CanvasRenderingContext2D, { body, hitBar, age }: Ring, k: number) {
    const half = canvas.height / 2, gap = RING_GAP * half, first = RING_RUN * half * age;
    const light = RING_LIGHT * smoothstep(0, 0.1, age) * (1 - age) * (1 + age);
    fillGlow(g, onCanvas(body, hitBar, k), Math.max(0, first - (RING_CIRCLES - 0.5) * gap), first + gap / 2, 48, r => {
      const behind = (first - r) / gap, crest = 0.5 + 0.5 * Math.cos(2 * Math.PI * behind);
      return css(RING_COLOURS[body]!, light * crest ** 4 * Math.exp(-0.5 * Math.max(0, behind)));
    });
  }

  function drawBody(g: CanvasRenderingContext2D, id: BodyId, k: number) {
    const { level } = bodies.get(id)!;
    if (level < 0.01) return;
    // Up close a planet is larger, softer and deeper in colour, or it would be a white disc.
    const [whole, close] = closeness(k), { cool, hot } = LOOKS[id];
    const size = planetSize(id, s) * whole * close ** 0.7, light = PLANET_LIGHT * level / close ** 0.5;
    const deep = hot.map(v => v ** close ** 0.4), reach = PLANET_REACH * size;
    fillGlow(g, onCanvas(id, bar, k), 0, reach, 40, distance => {
      const r = distance / size;
      // A soft disc with a sharp point of light in it, and around it a halo that is gone at `reach`.
      const disc = 0.55 * Math.exp(-0.2 * r ** 4) + 0.45 * Math.exp(-5 * r);
      const halo = 0.12 * Math.exp(-0.5 * r) * (1 - distance / reach) ** 3;
      return css(deep.map((v, i) => v * disc + cool[i] * halo) as unknown as Rgb, light);
    });
  }

  function frame(now: number) {
    request = requestAnimationFrame(frame);
    const dt = Math.max(0, Math.min(MAX_STEP, (now - last) / 1000));
    last = now;
    fit();
    if (!canvas.width || !canvas.height) return;
    step(dt);
    // Without motion there is nothing new to draw until the reader does something.
    if (still && !dirty) return;
    const k = Math.min(canvas.width, canvas.height) / 2 * zoom * 0.97;
    const moonLit = bodies.get('moon')!.thread * threadFade('moon', s) >= 0.01;
    if (dirty) {
      drawThreads(all!, one!, LAYERS.filter(id => id !== 'moon'), k);
      if (moonLit) drawThreads(around!, one!, ['moon'], k);
      dirty = false;
    }

    g!.setTransform(1, 0, 0, 1, 0, 0);
    g!.globalCompositeOperation = 'source-over';
    g!.fillStyle = BACKGROUND;
    g!.fillRect(0, 0, canvas.width, canvas.height);
    g!.globalCompositeOperation = 'screen';
    if (!still) for (const ring of ringsAt(bar, shown, joinedAt())) drawRing(g!, ring, k);
    g!.drawImage(threads, 0, 0);
    if (moonLit) {
      const [x, y] = onCanvas('earth', bar, k);
      g!.drawImage(circle, x - canvas.width / 2, y - canvas.height / 2);
    }
    for (const id of LAYERS) drawBody(g!, id, k);

    canvas.dataset.bar = bar.toFixed(4);
    if (figure) figure.dataset.viewpoint = s.toFixed(2);
  }

  function run(on: boolean) {
    cancelAnimationFrame(request);
    if (!on) return;
    last = performance.now();
    request = requestAnimationFrame(frame);
  }

  return {
    show(next) {
      for (const id of next) {
        if (!shown.includes(id)) Object.assign(bodies.get(id)!, { thread: 0, grown: 0, joined: bar });
      }
      shown = next;
    },
    look(next) { target = next; },
    run,
    destroy() { run(false); },
  };
}
