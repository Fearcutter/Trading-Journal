import { useMemo, useState } from 'react';
import { useSettings } from '../../context/SettingsContext';
import { analyzeCategoryField, analyzeCategoryCombinations, categoryExtractors } from '../../utils/confluence-analyzer';
import { confluenceLists, analyzeEdge, analyzeForCount, analyzeNetScore, analyzeAgainstCost, analyzeCombos } from '../../utils/confluence-insights';
import EdgeTable from './EdgeTable';
import StackingTable from './StackingTable';
import AgainstCost from './AgainstCost';
import IFVGStopMethodSection from './IFVGStopMethodSection';
import { usePLFormatter } from '../../hooks/usePLFormatter';
import ConfluenceTable from './ConfluenceTable';
import ConfluencePicker from './ConfluencePicker';
import CombinationAnalysis from './CombinationAnalysis';
import EmptyState from '../ui/EmptyState';
import { Layers } from 'lucide-react';
import type { Trade } from '../../types/trade';

type CategoryOption = {
  id: string;
  label: string;
  isMulti: boolean;
  extractor: (t: Trade) => string[];
};

export default function ConfluencesTab({ trades: allTrades }: { trades: Trade[] }) {
  const settings = useSettings();
  const { plField } = usePLFormatter();
  const [selectedCategory, setSelectedCategory] = useState('');

  // FOR / AGAINST include custom fields set to count as confluences (e.g. "TDI: Cross")
  const lists = useMemo(
    () => confluenceLists(settings.customCategories, settings.categorySectionOrder),
    [settings.customCategories, settings.categorySectionOrder]
  );
  // Trades nobody tagged say nothing about confluences, so they're left out rather than counted as having none
  const trades = useMemo(() => allTrades.filter(lists.isTagged), [allTrades, lists]);
  const hiddenList = settings.hiddenConfluences;
  const hidden = useMemo(() => new Set(hiddenList ?? []), [hiddenList]);
  const { forOf, againstOf } = lists;
  const forNames = useMemo(() => [...new Set(trades.flatMap(forOf))].sort(), [trades, forOf]);
  const againstNames = useMemo(() => [...new Set(trades.flatMap(againstOf))].sort(), [trades, againstOf]);
  // Turned-off confluences aren't listed by name, but they still count on the trades that have them
  const shown = useMemo(() => ({
    forOf: (t: Trade) => forOf(t).filter(n => !hidden.has(n)),
    againstOf: (t: Trade) => againstOf(t).filter(n => !hidden.has(n)),
  }), [forOf, againstOf, hidden]);
  const forEdge = useMemo(() => analyzeEdge(trades, shown.forOf, plField), [trades, shown, plField]);
  const againstEdge = useMemo(() => analyzeEdge(trades, shown.againstOf, plField), [trades, shown, plField]);
  const forCount = useMemo(() => analyzeForCount(trades, forOf, plField), [trades, forOf, plField]);
  const netScore = useMemo(() => analyzeNetScore(trades, forOf, againstOf, plField), [trades, forOf, againstOf, plField]);
  const againstCost = useMemo(() => analyzeAgainstCost(trades, againstOf, plField), [trades, againstOf, plField]);
  const combos3 = useMemo(() => analyzeCombos(trades, shown.forOf, plField, 3), [trades, shown, plField]);
  const combos2 = useMemo(() => analyzeCombos(trades, shown.forOf, plField, 2).filter(c => c.count < 3), [trades, shown, plField]);

  const categoryOptions: CategoryOption[] = useMemo(() => {
    const builtIn: CategoryOption[] = [
      { id: 'setupType', label: 'Setup Types', isMulti: false, extractor: categoryExtractors.setupType },
      { id: 'grade', label: 'Grades', isMulti: false, extractor: categoryExtractors.grade },
    ];
    const custom: CategoryOption[] = (settings.customCategories || []).map(cat => ({
      id: `custom_${cat.id}`,
      label: cat.name,
      isMulti: true,
      extractor: categoryExtractors.customField(cat.id),
    }));
    return [...builtIn, ...custom];
  }, [settings.customCategories]);

  const active = selectedCategory ? categoryOptions.find(c => c.id === selectedCategory) : null;

  const categoryStats = useMemo(
    () => active ? analyzeCategoryField(allTrades, plField, active.extractor) : [],
    [allTrades, plField, active]
  );

  const categoryCombos = useMemo(
    () => active?.isMulti ? analyzeCategoryCombinations(allTrades, plField, active.extractor) : [],
    [allTrades, plField, active]
  );

  if (allTrades.length === 0) {
    return (
      <EmptyState
        icon={<Layers size={48} />}
        title="No trades yet"
        description="Add trades to see confluence and category analytics."
      />
    );
  }

  return (
    <div className="space-y-6">
      {trades.length < allTrades.length && (
        <p className="text-sm text-slate-400">
          {allTrades.length - trades.length} of {allTrades.length} trades have no confluences logged, so the confluence tables leave them out.
        </p>
      )}
      <ConfluencePicker
        forNames={forNames}
        againstNames={againstNames}
        hidden={hidden}
        onChange={next => settings.updateSettings({ hiddenConfluences: next })}
      />
      <EdgeTable
        data={forEdge}
        title="Confluences (FOR): do they give me an edge?"
        subtitle="Trades with each confluence vs trades without it. Edge = R per trade with it minus without it. A win here is any trade that made points, whatever its label says."
      />
      {againstEdge.length > 0 && (
        <EdgeTable
          data={againstEdge}
          title="Confluences (AGAINST)"
          subtitle="A negative edge means trades with this warning did worse than trades without it."
        />
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <StackingTable rows={forCount} title="Does stacking help?" subtitle="Results by number of FOR confluences" labelHeader="FOR count" />
        <StackingTable rows={netScore} title="Net confluence score" subtitle="FOR count minus AGAINST count" labelHeader="Net score" />
      </div>
      <AgainstCost data={againstCost} />
      <CombinationAnalysis data={combos3} />
      <CombinationAnalysis data={combos2} title="Confluence Pair Analysis (Emerging)" subtitle="Combinations with 2 occurrences" />

      {categoryOptions.length > 0 && (
        <>
          <div className="border-t border-slate-700 pt-6">
            <div className="flex items-center gap-3">
              <label className="text-sm font-medium text-slate-400">Analyze additional category:</label>
              <select
                value={selectedCategory}
                onChange={e => setSelectedCategory(e.target.value)}
                className="px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-sm text-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select a category...</option>
                {categoryOptions.map(opt => (
                  <option key={opt.id} value={opt.id}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>

          {active && categoryStats.length > 0 && (
            <>
              <ConfluenceTable data={categoryStats} title={`${active.label} Performance`} />
              {active.isMulti && categoryCombos.length > 0 && (
                <CombinationAnalysis data={categoryCombos} />
              )}
            </>
          )}
        </>
      )}
      <IFVGStopMethodSection trades={allTrades} />
    </div>
  );
}
