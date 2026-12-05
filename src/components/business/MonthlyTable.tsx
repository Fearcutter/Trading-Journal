import Card from '../ui/Card';
import { money } from '../../utils/ror-sim/format';
import type { MonthRow } from '../../utils/business-ledger';

const monthName = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
const cost = (x: number) => (x ? <span className="text-rose-300">{money(-x)}</span> : <span className="text-slate-600">—</span>);
const signed = (x: number) => <span className={x >= 0 ? 'text-emerald-400' : 'text-rose-400'}>{money(x)}</span>;

/** Money in and out for each month, with the running total. */
export default function MonthlyTable({ rows }: { rows: MonthRow[] }) {
  return (
    <Card className="space-y-3">
      <h3 className="text-sm font-medium text-slate-300">Month by month</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-500">Nothing logged for this period yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm font-mono">
            <thead>
              <tr className="border-b border-slate-700 text-left text-xs font-sans text-slate-500">
                <th className="py-1.5 pr-3 font-medium">Month</th>
                <th className="py-1.5 pr-3 font-medium">Money in</th>
                <th className="py-1.5 pr-3 font-medium">Prop fees</th>
                <th className="py-1.5 pr-3 font-medium">Subscriptions</th>
                <th className="py-1.5 pr-3 font-medium">Coaching</th>
                <th className="py-1.5 pr-3 font-medium">Other</th>
                <th className="py-1.5 pr-3 font-medium">Net</th>
                <th className="py-1.5 font-medium">Running total</th>
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map(r => (
                <tr key={r.month} className="border-b border-slate-700/50">
                  <td className="py-1.5 pr-3 font-sans text-slate-200">{monthName(r.month)}</td>
                  <td className="py-1.5 pr-3">{r.moneyIn ? <span className="text-emerald-300">{money(r.moneyIn)}</span> : <span className="text-slate-600">—</span>}</td>
                  <td className="py-1.5 pr-3">{cost(r.propFees)}</td>
                  <td className="py-1.5 pr-3">{cost(r.subscriptions)}</td>
                  <td className="py-1.5 pr-3">{cost(r.coaching)}</td>
                  <td className="py-1.5 pr-3">{cost(r.other)}</td>
                  <td className="py-1.5 pr-3">{signed(r.net)}</td>
                  <td className="py-1.5">{signed(r.running)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
