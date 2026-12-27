/** Jobs on an animation studio's render farm. */
export interface RenderJob {
  id: string;
  shot: string;
  artist: string;
  status: 'Queued' | 'Rendering' | 'Done' | 'Failed';
  /** 0 to 1. */
  progress: number;
  frames: number;
}

const JOBS: [string, string, RenderJob['status'], number, number][] = [
  ['Harbor at dawn', 'Ines Okafor', 'Rendering', 0.62, 240],
  ['Harbor, wide', 'Ines Okafor', 'Done', 1, 180],
  ['Market crowd', 'Tomasz Wren', 'Failed', 0.31, 420],
  ['Market, close on hands', 'Leilani Voss', 'Rendering', 0.18, 96],
  ['Kite over rooftops', 'Dev Marchetti', 'Rendering', 0.84, 312],
  ['Rain on the tram', 'Yuki Abara', 'Queued', 0, 264],
  ['Tram interior', 'Yuki Abara', 'Queued', 0, 150],
  ['Lighthouse stairs', 'Tomasz Wren', 'Done', 1, 208],
  ['End title', 'Dev Marchetti', 'Done', 1, 72],
];

export const jobs: RenderJob[] = JOBS.map(([shot, artist, status, progress, frames], i) => ({
  id: `J-${i + 301}`,
  shot,
  artist,
  status,
  progress,
  frames,
}));
