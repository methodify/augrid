/** Fields: see shots/editing.mjs. */
export const SHOTS = [
  {
    name: 'tooltip-card',
    path: '/frame/display/tooltips/',
    width: 760,
    height: 260,
    steps: async (p, { sleep }) => {
      await p.hover(p.cell('L-12', 'now'));
      await sleep(400);
    },
  },
];
