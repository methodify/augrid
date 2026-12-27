import type { CellRendererParams, HeaderComp } from '@augrid/core';
import { DAY, NOW, clock, day, stamp, tideWindows } from './plan';
import type { Call, Vessel, Window } from './plan';

/** The clock a column of strips shares, with a line every `step` minutes. */
export interface Scale extends Window { step: number }
/** Monday 00:00 to Wednesday 12:00, for the whole terminal. */
export const DAYS_SCALE: Scale = { from: 0, to: 2.5 * DAY, step: DAY / 2 };
/** The hours around one ship's work. */
export function workScale(w: Window): Scale {
  const step = [60, 120, 180, 240, 360].find((n) => (w.to - w.from) / n <= 4) ?? 720;
  return { from: Math.floor(w.from / step) * step, to: Math.ceil((w.to + 10) / step) * step, step };
}
const x = (s: Scale, t: number) => Math.max(0, Math.min(100, ((t - s.from) / (s.to - s.from)) * 100));

function piece(host: HTMLElement, s: Scale, cls: string, from: number, to?: number) {
  if (from > s.to || (to ?? from) < s.from) return;
  const e = document.createElement('span');
  e.className = `harbor-${cls}`;
  e.style.left = `${x(s, from)}%`;
  if (to != null) e.style.width = `${x(s, to) - x(s, from)}%`;
  host.append(e);
}
const lane = (s: Scale, label: string) => {
  const e = document.createElement('span');
  e.className = 'harbor-lane';
  e.style.setProperty('--harbor-step', `${(s.step / (s.to - s.from)) * 100}%`);
  e.setAttribute('role', 'img');
  e.setAttribute('aria-label', label);
  return e;
};

/** One call on the clock: wait, work done, work to do, and the wait for water, over the tide windows. */
export function vesselStrip(p: CellRendererParams<Vessel>, booked: Window | null | undefined, missed: boolean): HTMLElement {
  const v = p.data!;
  const c = p.value as Call;
  const s = DAYS_SCALE;
  const e = lane(s, `Alongside ${stamp(c.berthed)}, finishes ${stamp(c.finish)}, sails ${stamp(c.sails)}`);
  if (p.pending) e.classList.add('harbor-moving');
  if (missed) e.classList.add('harbor-late');
  if (booked) for (const w of tideWindows(v.draft, s.from, s.to)) piece(e, s, Math.abs(w.to - booked.to) < 1 ? 'tide harbor-booked' : 'tide', w.from, w.to);
  if (c.berthed > v.eta) piece(e, s, 'wait', v.eta, c.berthed);
  piece(e, s, 'eta', v.eta);
  piece(e, s, 'work', c.berthed, c.finish);
  if (v.started != null) piece(e, s, 'done', v.started, v.sailed != null ? c.finish : Math.min(NOW, c.finish));
  if (c.sails - c.ready > 5) piece(e, s, 'hold', c.finish, c.sails);
  piece(e, s, 'now', NOW);
  return e;
}

/** One hatch on the same clock. */
export function hatchStrip(s: Scale, w: Window, share: number): HTMLElement {
  const e = lane(s, `${stamp(w.from)} to ${stamp(w.to)}`);
  piece(e, s, 'work', w.from, w.to);
  if (share > 0) piece(e, s, 'done', w.from, share < 1 ? NOW : w.to);
  piece(e, s, 'now', NOW);
  return e;
}

/** The clock over a column of strips. */
export const stripHeader = (scale: Scale) =>
  class implements HeaderComp {
    init() {
      const e = document.createElement('div');
      e.className = 'harbor-scale';
      for (let t = scale.from; t < scale.to; t += scale.step) {
        const s = document.createElement('span');
        s.style.left = `${x(scale, t)}%`;
        s.textContent = t % DAY === 0 ? day(t) : clock(t);
        e.append(s);
      }
      if (NOW >= scale.from && NOW <= scale.to) {
        const now = document.createElement('i');
        now.style.left = `${x(scale, NOW)}%`;
        e.append(now);
      }
      return e;
    }
  };
