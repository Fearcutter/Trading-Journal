import type { Instrument } from './instrument';
import type { FirmConfig } from '../utils/prop-ev';
import type { PracticeBankState } from '../utils/practice-bank';
import type { SimSetup } from '../utils/ror-sim/types';

export interface CustomCategory {
  id: string;
  name: string;
  options: string[];
  /** Join the trade page's FOR or AGAINST confluences instead of Custom Fields (null = off). */
  confluenceGroup?: 'for' | 'against' | null;
  /** Earlier on/off version of confluenceGroup; true meant FOR. */
  showUnderConfluences?: boolean;
}

export interface DashboardWidgetConfig {
  [key: string]: boolean;
}

export interface Settings {
  confluences: string[];
  /** The AGAINST list as stored; while `mirrorConfluences` is on it's kept but not used. */
  confluencesAgainst: string[];
  /** AGAINST uses the same list as FOR, so editing FOR changes both. */
  mirrorConfluences?: boolean;
  setupTypes: string[];
  grades: string[];
  instruments: Instrument[];
  defaultContracts: number;
  defaultInstrument: string;
  plDisplayMode: 'dollar' | 'points' | 'r';
  dashboardWidgets: DashboardWidgetConfig;
  customCategories: CustomCategory[];
  customHabitCategories: { key: string; label: string }[];
  tradingTimezone: string;
  categorySectionOrder: string[];
  /** Prop Firm EV page: the user's edits to the built-in firm rules, by firm id. */
  propFirmOverrides?: Record<string, FirmConfig>;
  /** Practice bank: money moved in, allocated to and returned from practice folders. */
  practiceBank?: PracticeBankState;
  /** Reasons offered when logging a potential trade. Unset means the defaults. */
  potentialReasons?: string[];
  /** Category Analytics: confluences not listed in the tables. They still count on the trades that have them. */
  hiddenConfluences?: string[];
  /** Category Analytics: the backtest group whose trades it looks at, or 'all'. Unset = the first group with a live start. */
  confluenceStrategy?: string;
  /** Category Analytics: the type (Liquidity, FVG...) a confluence belongs to, where the user changed it. */
  confluenceTypes?: Record<string, string>;
  /** Category Analytics: named, saved picks of backtest folders and sessions. */
  backtestGroups?: BacktestGroup[];
  /** Risk of Ruin & EV Simulator: saved firm setups. */
  rorSetups?: SimSetup[];
  /** Risk of Ruin & EV Simulator: named, saved firm comparisons. */
  firmComparisons?: SavedFirmComparison[];
  /** Commission rates new trades are charged. Unset = none entered. */
  commissions?: CommissionSettings;
}

/** Round-trip commission and fees in $ per contract, by instrument symbol. */
export interface CommissionSettings {
  default: Record<string, number>;
  /** A firm's own rates, by firm name. An instrument it leaves out uses the default. */
  firms?: Record<string, Record<string, number>>;
  /** Charge new backtest trades too. */
  backtests?: boolean;
}

/** A firm comparison you saved: which plans, their versions, and your numbers for them. */
export interface SavedFirmComparison {
  id: string;
  name: string;
  ticked: string[];
  targets: Record<string, number>;
  prices: Record<string, number>;
  contracts: Record<string, number>;
  rules: Record<string, number>;
  extras: { id: string; of: string }[];
  budget?: number;
}

export interface BacktestGroup {
  id: string;
  name: string;
  /** Folder and session ids. A folder means every session in it. */
  ids: string[];
  /** Live trades from this date on belong with the group. Unset = worked out from live sessions named after it. */
  liveFrom?: string;
  /** Backtest sessions the user said don't belong, so they stop being offered. */
  notInGroup?: string[];
}
