import type { PreEntryPicks } from './quick-log';

export type TradeDirection = 'long' | 'short';
export type TradeResult = 'win' | 'loss' | 'breakeven';
export type EmotionBefore = 'Calm/Focused' | 'Anxious' | 'Overconfident' | 'Revenge Trading' | 'FOMO' | 'Bored' | 'Frustrated';
export type EmotionAfter = 'Satisfied' | 'Regretful' | 'Relieved' | 'Frustrated' | 'Neutral';

/** Furthest target price reached before the original stop. 0 = didn't reach 1R. */
export type ReachedR = 0 | 1 | 1.5 | 2;
export const REACHED_R_OPTIONS: { value: ReachedR; label: string }[] = [
  { value: 0, label: 'Under 1R' },
  { value: 1, label: '1R' },
  { value: 1.5, label: '1.5R' },
  { value: 2, label: '2R+' },
];

/** Starting reasons for a potential trade; the user edits the list in Settings. */
export const DEFAULT_POTENTIAL_REASONS = ['Not at the screen', 'Chose to pass'];

// The first version saved short keys instead of the reason's text
const LEGACY_REASONS: Record<string, string> = { away: 'Not at the screen', passed: 'Chose to pass' };
export const potentialReasonLabel = (reason: string) => LEGACY_REASONS[reason] ?? reason;

export interface Trade {
  id: string;
  date: string; // ISO date string
  time: string; // HH:mm format
  exitTime?: string; // HH:mm, same timezone as time
  instrument: string; // e.g., 'NQ'
  direction: TradeDirection;
  entry: number;
  stopLoss: number;
  takeProfit: number;
  exitPrice: number;
  contracts: number;
  result: TradeResult;
  pointsPL: number;
  dollarPL: number;
  riskReward: number;
  setupType: string;
  confluences: string[];
  confluencesAgainst: string[];
  emotionBefore: EmotionBefore | '';
  emotionAfter: EmotionAfter | '';
  grade: string;
  preTradeNotes: string;
  postTradeNotes: string;
  setupScreenshot: string; // base64
  resultScreenshot: string; // base64
  additionalScreenshots?: string[]; // base64 array
  tags: string[];
  ifvgSize?: number;
  mae?: number;
  mfe?: number;
  drawback1R?: number;
  drawback2R?: number;
  returnedToBE?: boolean;
  afterBeOutcome?: 'hit_sl' | 'reversed_to_tp';
  overlap?: boolean;
  customFields?: Record<string, string[]>;
  accountIds?: string[];
  /** Exact $ result on an account, after commissions, when it differs from the net result × the account's copy size, by account id. */
  accountPL?: Record<string, number>;
  /** Commission and fees in $ for the trade as logged, fixed when saved. Missing = not recorded. dollarPL stays before commission. */
  commission?: number;
  /** The commission was typed in, not taken from the rates in Settings. */
  commissionManual?: boolean;
  /** Commission on each account at 1× copy size, by account id (firms charge different rates). */
  accountCommission?: Record<string, number>;
  sessionId?: string;
  /** A trade the user would have taken but didn't (not traded on any account). Kept out of real stats. */
  potential?: boolean;
  potentialReason?: string;
  reachedR?: ReachedR;
  /** Confluences locked in Quick Log before the result was known. */
  preEntry?: PreEntryPicks;
  createdAt: string; // ISO datetime
  updatedAt: string; // ISO datetime
}

export interface TradeFormData {
  date: string;
  time: string;
  exitTime?: string;
  instrument: string;
  direction: TradeDirection;
  entry: number | '';
  stopLoss: number | '';
  takeProfit: number | '';
  exitPrice: number | '';
  contracts: number;
  result: TradeResult;
  setupType: string;
  confluences: string[];
  confluencesAgainst: string[];
  emotionBefore: EmotionBefore | '';
  emotionAfter: EmotionAfter | '';
  grade: string;
  preTradeNotes: string;
  postTradeNotes: string;
  setupScreenshot: string;
  resultScreenshot: string;
  additionalScreenshots?: string[];

  tags: string[];
  ifvgSize?: number | '';
  mae?: number | '';
  mfe?: number | '';
  drawback1R?: number | '';
  drawback2R?: number | '';
  returnedToBE?: boolean;
  afterBeOutcome?: 'hit_sl' | 'reversed_to_tp';
  overlap?: boolean;
  customFields?: Record<string, string[]>;
  accountIds?: string[];
  accountPL?: Record<string, number>;
  commission?: number;
  commissionManual?: boolean;
  accountCommission?: Record<string, number>;
  pointsPL?: number;
  dollarPL?: number;
  riskReward?: number;
  sessionId?: string;
  potential?: boolean;
  potentialReason?: string;
  reachedR?: ReachedR;
  preEntry?: PreEntryPicks;
}
