let latest: { run: () => void; until: number } | null = null;

/** Ctrl or ⌘ + Z does what the Undo button in the message does, for as long as the message is there. */
export function offerUndo(run: () => void, ms: number) {
  const offer = { until: Date.now() + ms, run: () => { if (latest === offer) latest = null; run(); } };
  latest = offer;
  return offer.run;
}
export function undoLatest() {
  if (!latest || latest.until < Date.now()) return false;
  latest.run();
  return true;
}
