import { expect, it } from 'vitest';
import { planetSize } from './looks';

it('makes the Sun twice as large in its own view', () => {
  expect(planetSize('sun', 0)).toBe(10);
  expect(planetSize('sun', 1)).toBe(5);
});
it('keeps the size of every other body', () => {
  expect(planetSize('venus', 0)).toBe(7);
  expect(planetSize('venus', 1)).toBe(7);
});
