/**
 * Server clock offset. Hold and queue responses carry `serverNow`; the difference to the device clock is
 * remembered so every `expiresAt` / `readyUntil` comparison uses server time, not a skewed local clock.
 */
let offset = 0;
export const syncServerClock = (serverNow: number | undefined) => {
  if (typeof serverNow === 'number' && Number.isFinite(serverNow)) offset = serverNow - Date.now();
};
/** Server time in epoch ms. */
export const serverNow = () => Date.now() + offset;
