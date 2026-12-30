export function el(
  tag: string,
  className?: string,
  attrs?: Record<string, string>,
): HTMLElement {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
  return e;
}

export function clearChildren(e: HTMLElement): void {
  while (e.firstChild) e.removeChild(e.firstChild);
}

/** Find closest ancestor (or self) with the attribute, bounded by `stop`. */
export function closestWithAttr(
  start: Element | null,
  attr: string,
  stop: Element,
): HTMLElement | null {
  let cur: Element | null = start;
  while (cur && cur !== stop) {
    if ((cur as HTMLElement).hasAttribute?.(attr)) return cur as HTMLElement;
    cur = cur.parentElement;
  }
  return null;
}
