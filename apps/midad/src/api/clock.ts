/**
 * The mock server's "now". Production code never moves it; sanity scripts call `advance` to skip
 * ahead (hold expiry, QR windows, queue progress, refund window) without waiting.
 */
let skew = 0;
export const now = () => Date.now() + skew;
export const advance = (ms: number) => {
  skew += ms;
};
export const resetClock = () => {
  skew = 0;
};
