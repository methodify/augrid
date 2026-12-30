import { expect } from 'vitest';

/**
 * Run `pass` repeatedly and return the median time of one run in ms. A pause
 * by other work on the machine hits a few runs, and would move the mean.
 *
 * `check` runs after each pass, outside the timing. That's the real regression
 * signal: what is rendered stays in proportion to the viewport, whatever the
 * machine is doing.
 */
export function medianPass(passes: number, pass: (index: number) => void, check: () => void): number {
  const times: number[] = [];
  for (let i = 0; i < passes; i++) {
    const start = performance.now();
    pass(i);
    times.push(performance.now() - start);
    check();
  }
  times.sort((a, b) => a - b);
  return times[Math.floor(passes / 2)]!;
}

/**
 * The backstop for a slowdown of several times over. Limits are about five
 * times an idle machine's figure, so a busy laptop or a shared CI runner
 * rarely fails them. Run these files one at a time.
 */
export function expectUnder(ms: number, limit: number): void {
  expect(ms).toBeLessThan(limit);
}
