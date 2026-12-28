/** Only paths on this site. "//evil.com", "/\evil.com" and encoded variants would leave it. */
export function safeReturnTo(value: string | null | undefined): string {
  return value && /^\/(?![\\/%])/.test(value) && !/[\r\n\t]/.test(value) ? value : "/";
}

export function loginHref(returnTo: string) {
  const target = safeReturnTo(returnTo);
  return target === "/" ? "/login" : `/login?next=${encodeURIComponent(target)}`;
}
