/** Live and backtest keep these colours everywhere on the page. */
export const LIVE_COLOR = '#338ced';
export const BACKTEST_COLOR = '#e76624';

export const rColor = (r: number | null) => (r === null ? 'text-slate-400' : r > 0 ? 'text-emerald-400' : r < 0 ? 'text-rose-400' : 'text-slate-300');
