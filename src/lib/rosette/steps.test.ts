import { expect, it } from 'vitest';
import { addNext, buttonLabel, caption, EVERYONE, nextBody, ORDER, reach, START } from './steps';

it('starts with Earth alone', () => {
  expect(START).toEqual(['earth']);
  expect(caption(START)).toBe('Earth, where we are watching from.');
  expect(buttonLabel(START)).toBe('Add the Moon');
});
it('adds the others from the closest outwards', () => {
  expect(ORDER).toEqual(['moon', 'venus', 'mars', 'mercury', 'sun', 'jupiter', 'saturn', 'uranus', 'neptune']);
  let shown = START;
  for (const body of ORDER) { expect(nextBody(shown)).toBe(body); shown = addNext(shown); }
  expect(shown).toEqual(EVERYONE);
  expect(nextBody(shown)).toBeNull();
  expect(addNext(shown)).toEqual(EVERYONE);
  expect(buttonLabel(shown)).toBe('Start again');
});
it('names the bodies the way people do', () => {
  expect(buttonLabel(['earth', 'moon'])).toBe('Add Venus');
  expect(buttonLabel(['earth', 'moon', 'venus', 'mars', 'mercury'])).toBe('Add the Sun');
});
it('captions the body that joined last', () => {
  let shown = START;
  const captions = ORDER.map(() => caption(shown = addNext(shown)));
  expect(captions).toEqual([
    'The Moon, our nearest neighbor. Eight years bring 99 new moons.',
    'Venus comes closest of the planets. It draws five loops in eight years.',
    'Mars draws seven loops in 15 years.',
    'Mercury draws 22 loops in seven years.',
    'The Sun goes around us once a year, or so it looks from here.',
    'Jupiter draws 11 loops in 12 years.',
    'Saturn draws 28 loops in 29 years.',
    'Uranus draws 83 loops in 84 years.',
    'Neptune draws 163 loops in 164 years. That is everyone.',
  ]);
});
it('widens the view as bodies join, and never narrows it', () => {
  let shown = START, last = reach(shown, 1);
  expect(last).toBe(62);
  while (nextBody(shown)) { shown = addNext(shown); expect(reach(shown, 1)).toBeGreaterThanOrEqual(last); last = reach(shown, 1); }
  expect(last).toBe(535);
  expect(reach(START, 0)).toBe(205);
});
it('moves the frame evenly between the two viewpoints', () => {
  expect(reach(START, 0.5)).toBe(133.5);
  expect(reach(EVERYONE, 0)).toBe(530);
  expect(reach(EVERYONE, 0.5)).toBe(532.5);
});
