import { useMemo, useState } from 'react';
import { useSettings } from '../../../context/SettingsContext';
import type { Trade } from '../../../types/trade';
import { confluenceLists } from '../../../utils/confluence-insights';
import { compareLabels, findStandouts, splitByCompany, statOf, tagTrades, typeRules, type Pair, type Tags } from '../../../utils/confluence-overview';
import ComboChecker from './ComboChecker';
import CompareTable from './CompareTable';
import Standouts from './Standouts';
import TradesModal, { type OpenTrades } from './TradesModal';
import TypeEditor from './TypeEditor';
import TypeGrid from './TypeGrid';

export default function ConfluenceOverview({ live, backtest }: { live: Trade[]; backtest: Trade[] }) {
  const { customCategories, categorySectionOrder, confluenceTypes, hiddenConfluences } = useSettings();
  const [open, setOpen] = useState<OpenTrades | null>(null);
  const lists = useMemo(() => confluenceLists(customCategories, categorySectionOrder), [customCategories, categorySectionOrder]);
  const rules = useMemo(() => typeRules(customCategories, categorySectionOrder, confluenceTypes), [customCategories, categorySectionOrder, confluenceTypes]);
  const tags: Tags = useMemo(() => ({
    live: tagTrades(live.filter(lists.isTagged), lists.forOf, rules),
    backtest: tagTrades(backtest.filter(lists.isTagged), lists.forOf, rules),
  }), [live, backtest, lists, rules]);
  const untagged: Pair = useMemo(() => ({
    live: statOf(live.filter(t => !lists.isTagged(t))),
    backtest: statOf(backtest.filter(t => !lists.isTagged(t))),
  }), [live, backtest, lists]);
  const rows = useMemo(() => compareLabels(tags, rules), [tags, rules]);
  const standouts = useMemo(() => findStandouts(tags, rows), [tags, rows]);
  const hidden = useMemo(() => new Set(hiddenConfluences ?? []), [hiddenConfluences]);
  const show = (title: string, pair: Pair) => setOpen({ title, pair });
  const missing = [untagged.live.trades.length && `${untagged.live.trades.length} live`, untagged.backtest.trades.length && `${untagged.backtest.trades.length} backtest`].filter(Boolean).join(' and ');

  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-400">
        {tags.live.length} live and {tags.backtest.length} backtest trades with confluences logged.
        {missing && <> Left out: <button onClick={() => show('No confluences logged', untagged)} className="text-sky-300 hover:underline">{missing} with none logged</button>.</>}
      </p>
      <Standouts items={standouts} onOpen={show} />
      <TypeGrid tags={tags} order={rules.order} onOpen={show} />
      <CompareTable rows={rows} hidden={hidden} onOpen={row => setOpen({ title: row.name, pair: row, split: splitByCompany(tags, row.name, rules) })} />
      <ComboChecker tags={tags} rows={rows} hidden={hidden} rules={rules} onOpen={show} />
      <TypeEditor rows={rows} rules={rules} />
      {open && <TradesModal key={open.title} open={open} onClose={() => setOpen(null)} labelsOf={lists.forOf} />}
    </div>
  );
}
