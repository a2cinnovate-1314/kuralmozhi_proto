import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { ToastContainer } from './components/ui/Primitives';
import { RobotMascot } from './components/ui/RobotMascot';
import { GlobalVoiceProvider } from './components/voice/GlobalVoiceProvider';
import { useAppStore } from './store/useAppStore';

const DashboardModule = lazy(() =>
  import('./modules/DashboardModule').then((m) => ({ default: m.DashboardModule })),
);
const VoiceAssistantModule = lazy(() =>
  import('./modules/VoiceAssistantModule').then((m) => ({ default: m.VoiceAssistantModule })),
);
const SalesBillingModule = lazy(() =>
  import('./modules/SalesBillingModule').then((m) => ({ default: m.SalesBillingModule })),
);
const ProductsServicesModule = lazy(() =>
  import('./modules/ProductsServicesModule').then((m) => ({ default: m.ProductsServicesModule })),
);
const PurchasesInventoryModule = lazy(() =>
  import('./modules/PurchasesInventoryModule').then((m) => ({
    default: m.PurchasesInventoryModule,
  })),
);
const CustomersSuppliersModule = lazy(() =>
  import('./modules/CustomersSuppliersModule').then((m) => ({
    default: m.CustomersSuppliersModule,
  })),
);
const AccountsFinanceModule = lazy(() =>
  import('./modules/AccountsFinanceModule').then((m) => ({ default: m.AccountsFinanceModule })),
);
const GstTaxModule = lazy(() =>
  import('./modules/GstTaxModule').then((m) => ({ default: m.GstTaxModule })),
);
const ReportsCalculatorModule = lazy(() =>
  import('./modules/ReportsCalculatorModule').then((m) => ({ default: m.ReportsCalculatorModule })),
);
const SettingsAdminModule = lazy(() =>
  import('./modules/SettingsAdminModule').then((m) => ({ default: m.SettingsAdminModule })),
);

function RouteLoader() {
  return (
    <div className="km-glass rounded-[24px] p-10 flex items-center justify-center gap-3 text-sm text-[#6F554E]">
      <span className="w-2.5 h-2.5 rounded-full bg-[#F47750] animate-pulse" />
      Loading workspace module...
    </div>
  );
}

export default function App() {
  const initialized = useAppStore((s) => s.initialized);
  const initApp = useAppStore((s) => s.initApp);

  useEffect(() => {
    void initApp();
  }, [initApp]);

  if (!initialized) {
    return (
      <div className="min-h-screen km-abstract-bg flex flex-col items-center justify-center p-6 text-center">
        <RobotMascot state="thinking" size="md" />
        <h1 className="font-display text-2xl font-extrabold text-[#961F35] mt-4">KURALMOZHI</h1>
        <p className="text-sm text-[#6F554E] mt-1">
          Connecting universal AI business engine & authoritative database...
        </p>
      </div>
    );
  }

  return (
    <GlobalVoiceProvider>
      <AppShell>
        <Suspense fallback={<RouteLoader />}>
          <Routes>
            <Route path="/" element={<DashboardModule />} />
            <Route path="/assistant" element={<VoiceAssistantModule />} />
            <Route path="/billing" element={<SalesBillingModule />} />
            <Route path="/catalog" element={<ProductsServicesModule />} />
            <Route path="/inventory" element={<PurchasesInventoryModule />} />
            <Route path="/parties" element={<CustomersSuppliersModule />} />
            <Route path="/finance" element={<AccountsFinanceModule />} />
            <Route path="/gst" element={<GstTaxModule />} />
            <Route path="/reports" element={<ReportsCalculatorModule />} />
            <Route path="/settings" element={<SettingsAdminModule />} />
            <Route path="*" element={<DashboardModule />} />
          </Routes>
        </Suspense>
      </AppShell>
      <ToastContainer />
    </GlobalVoiceProvider>
  );
}
