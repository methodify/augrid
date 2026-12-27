/** The dev server lays build errors from any page over every page. Keep them out of the picture. */
const clear = (p) => p.ev(`document.head.append(Object.assign(document.createElement('style'), { textContent: 'vite-error-overlay{display:none!important}' }))`);
const ready = async (p, { sleep }) => {
  await p.until('[data-au-row-id="SOL-17"] [data-au-col="price"]');
  await clear(p);
  // Let the market move, then hold it, so both color schemes show the same moment.
  await sleep(1500);
  await p.ev(`document.querySelector('.power-run button').click()`);
  await p.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 });
};
export const SHOTS = [
  { name: 'app-power', path: '/demos/power/', width: 1440, height: 900, steps: ready },
  {
    // The solar hours: prices below zero, and a position over its limit.
    name: 'app-power-midday', path: '/demos/power/', width: 1440, height: 900, clip: '#crop',
    steps: async (p, tools) => {
      await ready(p, tools);
      await p.ev(`(() => {
        const at = (row, col) => document.querySelector('[data-au-row-id="' + row + '"] [data-au-col="' + col + '"]').getBoundingClientRect();
        const a = at('SOL-10', 'delivery'), b = at('SOL-17', 'price'), d = document.createElement('div'); d.id = 'crop';
        d.style.cssText = 'position:fixed;pointer-events:none;left:' + a.left + 'px;top:' + (a.top - 64) + 'px;width:' + (b.right - a.left) + 'px;height:' + (b.bottom - a.top + 64) + 'px';
        document.body.append(d);
      })()`);
    },
  },
];
