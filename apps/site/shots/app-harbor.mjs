const settle = async (p, { sleep }) => {
  // A tab behind another one doesn't paint.
  await p.send('Page.bringToFront');
  await p.until('.harbor-hatches .au-row .au-cell');
  await sleep(800);
};
/** Lindqvist Bay on its way to berth 1, with every time it would move. */
const drag = async (p, tools) => {
  const { sleep } = tools;
  await settle(p, tools);
  const from = await p.until('[data-au-row-id="HV-2632"] [data-au-row-drag]');
  const to = await p.until('[data-au-row-id="HV-2620"] [data-au-col="moves"]');
  await p.mouse('mousePressed', from[0], from[1]);
  for (const k of [0.3, 0.7, 1]) await p.mouse('mouseMoved', from[0] + (to[2] - 12 - from[0]) * k, from[1] + (to[3] + 3 - from[1]) * k, { buttons: 1 });
  await sleep(400);
};
const page = { path: '/demos/harbor/', width: 1440, height: 1010, ready: '.harbor-grid' };
export const SHOTS = [
  { ...page, name: 'app-harbor', steps: drag },
  { ...page, name: 'app-harbor-hatches', clip: '.harbor-hatches', steps: settle },
];
