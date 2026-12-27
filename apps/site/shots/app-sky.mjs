const page = { path: '/demos/sky/', width: 1440, height: 1010, ready: '.sky-plots canvas' };
const settle = (p, { sleep }) => sleep(1500);
export const SHOTS = [
  { ...page, name: 'app-sky', steps: settle },
  { ...page, name: 'app-sky-plots', clip: '.sky-plots', steps: settle },
  {
    ...page, name: 'app-sky-filters', clip: '.sky-grid',
    steps: async (p, tools) => {
      await settle(p, tools);
      await p.ev("[...document.querySelectorAll('.sky-grid [role=tab]')].find((b) => /Filters/.test(b.textContent)).click()");
      await tools.sleep(600);
      const [, y, x, , w] = await p.until('.sky-grid .sky-range:nth-of-type(1) .sky-bars');
      await p.mouse('mousePressed', x + w * 0.02, y);
      await p.mouse('mouseMoved', x + w * 0.6, y, { buttons: 1 });
      await p.mouse('mouseReleased', x + w * 0.6, y);
      await tools.sleep(1200);
    },
  },
];
