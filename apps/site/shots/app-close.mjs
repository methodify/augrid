/** The dev server lays build errors from any page over every page. Keep them out of the picture. */
const clear = async (p) => {
  await p.until('[data-au-row-id="6310-2"] [data-au-col="adjustment"]');
  await p.ev(`document.head.append(Object.assign(document.createElement('style'), { textContent: 'vite-error-overlay{display:none!important}' }))`);
  await new Promise((r) => setTimeout(r, 500));
};
/** Frames a block of cells, so the crop ends on a row and a column rule. */
const frame = (p, from, to, pad = 0) => p.ev(`(() => {
  const a = document.querySelector(${JSON.stringify(from)}).getBoundingClientRect(), b = document.querySelector(${JSON.stringify(to)}).getBoundingClientRect();
  const d = document.createElement('div'); d.id = 'crop';
  d.style.cssText = 'position:fixed;pointer-events:none;left:' + a.left + 'px;top:' + (a.top - ${pad}) + 'px;width:' + (b.right - a.left) + 'px;height:' + (b.bottom - a.top + ${pad}) + 'px';
  document.body.append(d);
})()`);
const label = (row) => `[data-au-row-id="${row}"] [data-au-col^="au-"]`;
const cell = (row, col) => `[data-au-row-id="${row}"] [data-au-col="${col}"]`;

export const SHOTS = [
  { name: 'app-close', path: '/demos/close/', width: 1440, height: 900, steps: clear },
  {
    // One entry, and every subtotal it moves.
    name: 'app-close-entry', path: '/demos/close/', width: 1440, height: 900, clip: '#crop',
    steps: async (p) => { await clear(p); await frame(p, label('opex'), cell('operating-margin', 'variancePct')); },
  },
  {
    // Variances over the threshold, with late postings and missing explanations.
    name: 'app-close-review', path: '/demos/close/', width: 1440, height: 900, clip: '.close-grid',
    steps: async (p, { sleep }) => {
      await clear(p);
      await p.ev(`[...document.querySelectorAll('.close button')].find((b) => b.textContent === 'Discard').click()`);
      await p.ev(`document.querySelectorAll('.close-views button')[1].click()`);
      await sleep(400);
      await p.click(cell('5220', 'variance'));
      await p.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 });
    },
  },
];
