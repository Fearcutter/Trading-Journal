import type { TradeDirection } from './trade';

/** What was picked before the trade. Never edited after it's saved. */
export interface PreEntryPicks {
  quickLogId: string;
  /** When Take or Skip was tapped (ISO datetime, device clock). */
  at: string;
  decision: 'take' | 'skip';
  /** Main list picks. Empty means "None" was chosen. */
  confluences: string[];
  /** Picks per custom field asked for, by field id. Empty means "None" was chosen. */
  customFields: Record<string, string[]>;
}

export interface QuickLog extends Omit<PreEntryPicks, 'quickLogId'> {
  id: string;
  direction: TradeDirection;
  /** The trade it was finished as. */
  tradeId?: string;
  /** Thrown away without a trade. Kept, so discarded logs can still be counted. */
  discarded?: boolean;
}
