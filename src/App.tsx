import type { ReactNode } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ViewProvider, useView } from './context/ViewContext';
import { TradeProvider } from './context/TradeContext';
import { SettingsProvider } from './context/SettingsContext';
import { JournalProvider } from './context/JournalContext';
import { BacktestProvider } from './context/BacktestContext';
import { LiveSessionProvider } from './context/LiveSessionContext';
import LiveTradingSessionPage from './pages/LiveTradingSessionPage';
import { PlaybookProvider } from './context/PlaybookContext';
import { HabitProvider } from './context/HabitContext';
import { ApexAccountProvider } from './context/ApexAccountContext';
import MigrationGate from './components/MigrationGate';
import AppLayout from './components/layout/AppLayout';
import AuthPage from './pages/AuthPage';
import CoachInviteClaim from './components/CoachInviteClaim';
import { pendingInviteToken } from './utils/coach-invite';
import DashboardPage from './pages/DashboardPage';
import LiveTradingPage from './pages/LiveTradingPage';
import TradeDetailPage from './pages/TradeDetailPage';
import CalendarPage from './pages/CalendarPage';
import ConfluencesPage from './pages/ConfluencesPage';
import AnalyticsPage from './pages/AnalyticsPage';
import MFEMAEPage from './pages/MFEMAEPage';
import SettingsPage from './pages/SettingsPage';
import RiskCalculatorPage from './pages/RiskCalculatorPage';
import PlaybookPage from './pages/PlaybookPage';
import BacktestingPage from './pages/BacktestingPage';
import BacktestSessionPage from './pages/BacktestSessionPage';
import BacktestFolderPage from './pages/BacktestFolderPage';
import HabitsPage from './pages/HabitsPage';
import ApexAccountsPage from './pages/ApexAccountsPage';
import BusinessPage from './pages/BusinessPage';
import PropFirmEVPage from './pages/PropFirmEVPage';
import QuickLogPage from './pages/QuickLogPage';
import RiskOfRuinPage from './pages/RiskOfRuinPage';

/** Local-data migration only ever runs for the owner's own journal. */
function OwnerMigrationGate({ children }: { children: ReactNode }) {
  const { readOnly } = useView();
  if (readOnly) return <>{children}</>;
  return <MigrationGate>{children}</MigrationGate>;
}

function AuthGate() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="text-slate-400">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  const inviteToken = pendingInviteToken();
  if (inviteToken) {
    return <CoachInviteClaim token={inviteToken} />;
  }

  return (
    <ViewProvider>
    <OwnerMigrationGate>
      <TradeProvider>
        <BacktestProvider>
        <LiveSessionProvider>
        <JournalProvider>
          <PlaybookProvider>
            <HabitProvider>
            <ApexAccountProvider>
            <SettingsProvider>
          <BrowserRouter>
            <Toaster
              position="bottom-right"
              toastOptions={{
                style: {
                  background: '#1e293b',
                  color: '#f8fafc',
                  border: '1px solid #334155',
                },
              }}
            />
            <Routes>
              {/* Full screen, without the sidebar, so it fits a phone */}
              <Route path="/quick" element={<QuickLogPage />} />
              <Route element={<AppLayout />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/live-trading" element={<LiveTradingPage />} />
                <Route path="/live-trading/:sessionId" element={<LiveTradingSessionPage />} />
                <Route path="/trades/:id" element={<TradeDetailPage />} />
                <Route path="/calendar" element={<CalendarPage />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/mfe-mae" element={<MFEMAEPage />} />
                <Route path="/journal" element={<HabitsPage />} />
                <Route path="/habits" element={<HabitsPage />} />
                <Route path="/playbook" element={<PlaybookPage />} />
                <Route path="/confluences" element={<ConfluencesPage />} />
                <Route path="/category-analytics" element={<ConfluencesPage />} />
                <Route path="/risk-calculator" element={<RiskCalculatorPage />} />
                <Route path="/backtesting" element={<BacktestingPage />} />
                <Route path="/backtesting/folder/:folderId" element={<BacktestFolderPage />} />
                <Route path="/backtesting/:sessionId" element={<BacktestSessionPage />} />
                <Route path="/apex-accounts" element={<ApexAccountsPage />} />
                <Route path="/business" element={<BusinessPage />} />
                <Route path="/prop-ev" element={<PropFirmEVPage />} />
                <Route path="/ror-sim" element={<RiskOfRuinPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>
            </Routes>
          </BrowserRouter>
            </SettingsProvider>
            </ApexAccountProvider>
            </HabitProvider>
          </PlaybookProvider>
        </JournalProvider>
        </LiveSessionProvider>
        </BacktestProvider>
      </TradeProvider>
    </OwnerMigrationGate>
    </ViewProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  );
}
