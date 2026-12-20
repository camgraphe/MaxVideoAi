// Exact, unprefixed lesson paths shared by routing and previously stored journey touches.
export function academyRedirectTarget(path: unknown) {
  return path === '/academy/first-video' ? '/academy/text-to-video' : undefined;
}
