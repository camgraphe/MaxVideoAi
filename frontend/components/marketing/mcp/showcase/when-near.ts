// Run once, including deep links and keyboard navigation. Disconnect on unmount.
export function whenNear(element: HTMLElement, signal: AbortSignal, reveal: () => void, margin = 180) {
  if (signal.aborted) return;
  if (typeof IntersectionObserver === 'undefined') {
    reveal();
    return;
  }
  let pending = true;
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) load();
    },
    { rootMargin: `${margin}px 0px` },
  );
  function detach() {
    pending = false;
    observer.disconnect();
    element.removeEventListener('focusin', load);
    element.removeEventListener('pointerdown', load);
    signal.removeEventListener('abort', detach);
  }
  function load() {
    if (!pending) return;
    detach();
    if (!signal.aborted) reveal();
  }
  observer.observe(element);
  element.addEventListener('focusin', load);
  element.addEventListener('pointerdown', load);
  signal.addEventListener('abort', detach, { once: true });
}
