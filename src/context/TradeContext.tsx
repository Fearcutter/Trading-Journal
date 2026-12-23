import { createContext, useContext, type ReactNode, useCallback, useMemo } from 'react';
import { v4 as uuidv4 } from 'uuid';
import type { Trade, TradeFormData } from '../types/trade';
import { useSupabaseList } from '../hooks/useSupabaseList';

/** Map legacy `returnedTo1R` → `returnedToBE` for existing Supabase records */
function normalizeTrade(trade: Trade): Trade {
  const raw = trade as unknown as Record<string, unknown>;
  if ('returnedTo1R' in raw && !('returnedToBE' in raw)) {
    const { returnedTo1R, ...rest } = raw;
    return { ...rest, returnedToBE: returnedTo1R } as Trade;
  }
  return trade;
}

interface TradeContextValue {
  /** Trades actually taken. Every stat, balance and payout uses these. */
  trades: Trade[];
  /** Taken plus potential trades, for the live session trade log and comparison. */
  allTrades: Trade[];
  loading: boolean;
  addTrade: (data: TradeFormData) => Trade;
  updateTrade: (id: string, updates: Partial<Trade>) => void;
  /** Many trades at once, saved together. */
  updateTrades: (updates: ReadonlyMap<string, Partial<Trade>>) => void;
  deleteTrade: (id: string) => void;
  deleteTrades: (ids: string[]) => void;
  importTrades: (trades: Trade[]) => void;
  clearAllTrades: () => void;
}

/** A form number field: blank stays unset, but 0 is kept (an MFE of 0 is real data). */
function optionalNumber(value: number | '' | undefined): number | undefined {
  return value === '' || value == null ? undefined : Number(value);
}

const TradeContext = createContext<TradeContextValue | null>(null);

export function TradeProvider({ children }: { children: ReactNode }) {
  const [rawTrades, setTrades, loading] = useSupabaseList<Trade>('trades', { screenshotFields: ['setupScreenshot', 'resultScreenshot', 'additionalScreenshots'] });
  const allTrades = useMemo(() => rawTrades.map(normalizeTrade), [rawTrades]);
  const trades = useMemo(() => allTrades.filter(t => !t.potential), [allTrades]);

  const addTrade = useCallback((data: TradeFormData): Trade => {
    const now = new Date().toISOString();
    const trade: Trade = {
      id: uuidv4(),
      date: data.date,
      time: data.time,
      exitTime: data.exitTime || undefined,
      instrument: data.instrument,
      direction: data.direction,
      entry: Number(data.entry),
      stopLoss: Number(data.stopLoss),
      takeProfit: Number(data.takeProfit),
      exitPrice: Number(data.exitPrice),
      contracts: data.contracts,
      result: data.result,
      pointsPL: data.pointsPL ?? 0,
      dollarPL: data.dollarPL ?? 0,
      riskReward: data.riskReward ?? 0,
      setupType: data.setupType,
      confluences: data.confluences,
      confluencesAgainst: data.confluencesAgainst || [],
      emotionBefore: data.emotionBefore,
      emotionAfter: data.emotionAfter,
      grade: data.grade,
      preTradeNotes: data.preTradeNotes,
      postTradeNotes: data.postTradeNotes,
      setupScreenshot: data.setupScreenshot,
      resultScreenshot: data.resultScreenshot,
      additionalScreenshots: data.additionalScreenshots?.length ? data.additionalScreenshots : undefined,
      tags: data.tags,
      customFields: data.customFields || {},
      ifvgSize: data.ifvgSize ? Number(data.ifvgSize) : undefined,
      mae: optionalNumber(data.mae),
      mfe: optionalNumber(data.mfe),
      drawback1R: optionalNumber(data.drawback1R),
      drawback2R: optionalNumber(data.drawback2R),
      returnedToBE: data.returnedToBE,
      afterBeOutcome: data.afterBeOutcome,
      overlap: data.overlap,
      accountIds: data.accountIds?.length ? data.accountIds : undefined,
      accountPL: data.accountPL && Object.keys(data.accountPL).length ? data.accountPL : undefined,
      commission: data.commission,
      commissionManual: data.commissionManual || undefined,
      accountCommission: data.accountCommission,
      sessionId: data.sessionId || undefined,
      potential: data.potential || undefined,
      potentialReason: data.potential ? data.potentialReason : undefined,
      reachedR: data.reachedR,
      preEntry: data.preEntry,
      createdAt: now,
      updatedAt: now,
    };
    setTrades(prev => [trade, ...prev]);
    return trade;
  }, [setTrades]);

  const updateTrade = useCallback((id: string, updates: Partial<Trade>) => {
    setTrades(prev =>
      prev.map(t =>
        t.id === id ? { ...t, ...updates, updatedAt: new Date().toISOString() } : t
      )
    );
  }, [setTrades]);

  const updateTrades = useCallback((updates: ReadonlyMap<string, Partial<Trade>>) => {
    const now = new Date().toISOString();
    setTrades(prev => prev.map(t => {
      const u = updates.get(t.id);
      return u ? { ...t, ...u, updatedAt: now } : t;
    }));
  }, [setTrades]);

  const deleteTrade = useCallback((id: string) => {
    setTrades(prev => prev.filter(t => t.id !== id));
  }, [setTrades]);

  const deleteTrades = useCallback((ids: string[]) => {
    const idSet = new Set(ids);
    setTrades(prev => prev.filter(t => !idSet.has(t.id)));
  }, [setTrades]);

  const importTrades = useCallback((newTrades: Trade[]) => {
    setTrades(prev => {
      const existingIds = new Set(prev.map(t => t.id));
      const unique = newTrades.filter(t => !existingIds.has(t.id));
      return [...prev, ...unique];
    });
  }, [setTrades]);

  const clearAllTrades = useCallback(() => {
    setTrades([]);
  }, [setTrades]);

  return (
    <TradeContext.Provider value={{ trades, allTrades, loading, addTrade, updateTrade, updateTrades, deleteTrade, deleteTrades, importTrades, clearAllTrades }}>
      {children}
    </TradeContext.Provider>
  );
}

export function useTrades() {
  const context = useContext(TradeContext);
  if (!context) throw new Error('useTrades must be used within TradeProvider');
  return context;
}
