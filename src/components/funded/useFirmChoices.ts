import { useMemo } from 'react';
import { useSettings } from '../../context/SettingsContext';
import { usePropFirms, firmLabel } from '../backtest/usePropFirms';
import { LUCID_FLEX_50K, setupFromFirm } from '../../utils/ror-sim/presets';
import type { SimSetup } from '../../utils/ror-sim/types';

export interface FirmChoice {
  id: string;
  label: string;
  group: 'Prop Firm EV' | 'Simulator setups';
  /** The firm's name, for grouping. */
  firm: string;
  setup: SimSetup;
}

/** Every firm and plan an account can be started from: Prop Firm EV firms, then saved simulator setups. */
export function useFirmChoices(): FirmChoice[] {
  const firms = usePropFirms();
  const { rorSetups } = useSettings();
  return useMemo(() => {
    const fromFirms: FirmChoice[] = firms.map(f => ({
      id: `firm:${f.id}`, label: firmLabel(f), group: 'Prop Firm EV', firm: f.firm, setup: { ...setupFromFirm(f), name: firmLabel(f) },
    }));
    const saved = [LUCID_FLEX_50K, ...(rorSetups ?? []).filter(s => s.id !== LUCID_FLEX_50K.id)];
    const fromSim: FirmChoice[] = saved.map(s => ({ id: `sim:${s.id}`, label: s.name, group: 'Simulator setups', firm: 'Your simulator setups', setup: s }));
    return [...fromFirms, ...fromSim];
  }, [firms, rorSetups]);
}
