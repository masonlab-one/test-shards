/**
 * Seconds as written in timings files and plan listings: at least one and at most three decimals, a dot as the
 * decimal separator whatever the locale (`12.0`, `0.25`, `3.125`).
 */
export function formatSeconds(value: number): string {
  const fixed = (Math.round(value * 1000) / 1000).toFixed(3);
  return fixed.replace(/(\.\d)0{1,2}$/, '$1').replace(/(\.\d\d)0$/, '$1');
}
