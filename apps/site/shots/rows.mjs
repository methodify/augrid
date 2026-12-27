/** Fields: see scripts/shots.mjs. */
export const SHOTS = [
  {
    name: 'row-drag',
    path: '/frame/rows/row-dragging/',
    width: 760,
    height: 330,
    steps: async (page) => {
      const cell = (id) => `[data-au-row-id="${id}"] [data-au-col="title"]`;
      await page.drag(`${cell('s7')} [data-au-row-drag]`, cell('s3'), { release: false });
    },
  },
];
