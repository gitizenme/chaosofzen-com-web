// Brings the figure of RosetteFigure.astro to life. The page is built with the still picture and hidden controls, and
// stays that way where this cannot run.
import { createRenderer } from './renderer';
import { EVERYONE, START, addNext, buttonLabel, caption, nextBody, type Shown } from './steps';

/** A drag across this much of the picture goes all the way from Earth to the Sun. */
const DRAG_SPAN = 0.6;

export function startFigure(root: HTMLElement): void {
  const part = <T extends HTMLElement>(name: string): T => {
    const found = root.querySelector<T>(`[data-part="${name}"]`);
    if (!found) throw new Error(`The figure has no part "${name}".`);
    return found;
  };
  const still = part('still'), stage = part('stage'), canvas = part<HTMLCanvasElement>('canvas');
  const controls = part('controls'), note = part('note'), says = part('caption'), slider = part<HTMLInputElement>('slider');
  const nextButton = part('next'), allButton = part('all');

  const created = createRenderer(canvas, { still: matchMedia('(prefers-reduced-motion: reduce)').matches });
  if (!created) {
    controls.hidden = note.hidden = true;
    return;
  }
  const renderer = created;

  let shown: Shown = START;
  /** The slider: 0 is Earth, 1 is the Sun. */
  let toSun = 0;
  let grab: { pointer: number; x: number; toSun: number } | null = null;

  function show(next: Shown) {
    shown = next;
    renderer.show(shown);
    root.dataset.shown = shown.join(' ');
    says.textContent = caption(shown);
    nextButton.textContent = buttonLabel(shown);
    allButton.hidden = nextBody(shown) === null;
  }

  function look(next: number) {
    toSun = Math.max(0, Math.min(1, next));
    slider.value = String(toSun);
    renderer.look(1 - toSun);
  }

  nextButton.addEventListener('click', () => {
    if (nextBody(shown)) return show(addNext(shown));
    show(START);
    look(0);
  });
  allButton.addEventListener('click', () => {
    // This button goes away, so keep the keyboard's place on the one beside it.
    nextButton.focus();
    show(EVERYONE);
  });
  slider.addEventListener('input', () => look(Number(slider.value)));

  function endDrag(event: PointerEvent) {
    if (grab?.pointer === event.pointerId) grab = null;
  }
  stage.addEventListener('pointerdown', event => {
    // On a Mac, Control and a click open the context menu.
    if (!event.isPrimary || event.button !== 0 || event.ctrlKey) return;
    grab = { pointer: event.pointerId, x: event.clientX, toSun };
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove', event => {
    if (grab?.pointer !== event.pointerId) return;
    // The button was let go where the page could not see it.
    if (event.buttons === 0) return endDrag(event);
    look(grab.toSun + (event.clientX - grab.x) / (stage.clientWidth * DRAG_SPAN));
  });
  stage.addEventListener('pointerup', endDrag);
  // The touch turned out to be a scroll of the page, so undo what it moved.
  stage.addEventListener('pointercancel', event => {
    if (grab?.pointer === event.pointerId) look(grab.toSun);
    endDrag(event);
  });

  look(0);
  still.hidden = true;
  stage.hidden = false;
  for (const waiting of [controls, note]) delete waiting.dataset.waiting;

  let onScreen = false;
  const update = () => renderer.run(onScreen && !document.hidden);
  new IntersectionObserver(entries => {
    onScreen = entries[entries.length - 1].isIntersecting;
    update();
  }).observe(canvas);
  document.addEventListener('visibilitychange', update);
}
