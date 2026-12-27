/** See editing.mjs for the fields. */
const rightClick = async (p, sel) => {
  const [x, y] = await p.until(sel);
  await p.mouse('mouseMoved', x, y);
  await p.mouse('mousePressed', x, y, { button: 'right' });
  await p.mouse('mouseReleased', x, y, { button: 'right' });
};

export const SHOTS = [
  {
    name: 'tools-context-menu', path: '/frame/tools/menus/', width: 900, height: 540,
    steps: async (p, { sleep }) => {
      await rightClick(p, p.cell('ST-103', 'district'));
      await sleep(150);
      await p.key('ArrowDown');
      await p.key('ArrowRight');
      await p.key('ArrowDown');
    },
  },
  {
    name: 'tools-column-menu', path: '/frame/tools/menus/', width: 900, height: 480,
    steps: (p) => p.click('[data-au-col-menu="trips"]'),
  },
  { name: 'tools-side-bar-columns', path: '/frame/tools/side-bar/', width: 900, height: 600 },
  {
    name: 'tools-side-bar-filters', path: '/frame/tools/side-bar/', width: 900, height: 600,
    steps: async (p, { sleep }) => {
      await p.click('[data-au-panel-btn="filters"]');
      await sleep(150);
      await p.click('.au-panel-filter-entry input');
      await p.type('hill');
    },
  },
];
