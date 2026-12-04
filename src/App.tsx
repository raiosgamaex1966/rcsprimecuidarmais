import React from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { ThemeProvider, useTheme } from "./contexts/ThemeContext";
import { ToastProvider } from "./contexts/ToastContext";
import { AppProvider, useApp } from "./contexts/AppContext";
import { AppShell } from "./components/AppShell";
import { ElderShell } from "./components/ElderShell";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { MedicationsPage } from "./pages/MedicationsPage";
import { PrescriptionsPage } from "./pages/PrescriptionsPage";
import { AppointmentsPage } from "./pages/AppointmentsPage";
import { HydrationWellnessPage } from "./pages/HydrationWellnessPage";
import { ReportsPage } from "./pages/ReportsPage";
import { EmergencyCaregiversPage } from "./pages/EmergencyCaregiversPage";
import { WhatsAppCenterPage } from "./pages/WhatsAppCenterPage";
import { SettingsPage } from "./pages/SettingsPage";
import { ElderHomePage } from "./pages/elder/ElderHomePage";
import { ElderMedicationsPage } from "./pages/elder/ElderMedicationsPage";
import { ElderWaterPage } from "./pages/elder/ElderWaterPage";
import { ElderCheckinPage } from "./pages/elder/ElderCheckinPage";
import { ElderAppointmentsPage } from "./pages/elder/ElderAppointmentsPage";
import { ElderEmergencyPage } from "./pages/elder/ElderEmergencyPage";

function AppRoutes() {
  const { isReady, isAuthenticated, tenant } = useApp();
  const { portalMode } = useTheme();

  if (!isReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--ink)] p-6">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="w-14 h-14 rounded-2xl bg-[var(--accent)] text-white flex items-center justify-center font-display font-extrabold text-2xl shadow-sm">
            C+
          </div>
          <p className="font-display font-semibold text-xl">Carregando RCS Prime Cuidar +...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  const defaultRoute =
    portalMode === "elder" || tenant?.portal_default === "elder" ? "/idoso" : "/tutor/dashboard";

  return (
    <Routes>
      {/* =====================================================================
          PORTAL DO IDOSO (Visual, Acessível, Inclusivo, Sem Jargão Técnico)
         ===================================================================== */}
      <Route
        path="/idoso"
        element={
          <ElderShell>
            <ElderHomePage />
          </ElderShell>
        }
      />
      <Route
        path="/idoso/remedios"
        element={
          <ElderShell>
            <ElderMedicationsPage />
          </ElderShell>
        }
      />
      <Route
        path="/idoso/agua"
        element={
          <ElderShell>
            <ElderWaterPage />
          </ElderShell>
        }
      />
      <Route
        path="/idoso/como-estou"
        element={
          <ElderShell>
            <ElderCheckinPage />
          </ElderShell>
        }
      />
      <Route
        path="/idoso/consultas"
        element={
          <ElderShell>
            <ElderAppointmentsPage />
          </ElderShell>
        }
      />
      <Route
        path="/idoso/ajuda"
        element={
          <ElderShell>
            <ElderEmergencyPage />
          </ElderShell>
        }
      />

      {/* =====================================================================
          PAINEL DO TUTOR / CUIDADOR (Gestão Clínica, Relatórios & Automação)
         ===================================================================== */}
      <Route
        path="/tutor/dashboard"
        element={
          <AppShell>
            <DashboardPage />
          </AppShell>
        }
      />
      <Route
        path="/tutor/medicamentos"
        element={
          <AppShell>
            <MedicationsPage />
          </AppShell>
        }
      />
      <Route
        path="/tutor/receitas"
        element={
          <AppShell>
            <PrescriptionsPage />
          </AppShell>
        }
      />
      <Route
        path="/tutor/consultas"
        element={
          <AppShell>
            <AppointmentsPage />
          </AppShell>
        }
      />
      <Route
        path="/tutor/hidratacao"
        element={
          <AppShell>
            <HydrationWellnessPage />
          </AppShell>
        }
      />
      <Route
        path="/tutor/relatorios"
        element={
          <AppShell>
            <ReportsPage />
          </AppShell>
        }
      />
      <Route
        path="/tutor/emergencia"
        element={
          <AppShell>
            <EmergencyCaregiversPage />
          </AppShell>
        }
      />
      <Route
        path="/tutor/whatsapp"
        element={
          <AppShell>
            <WhatsAppCenterPage />
          </AppShell>
        }
      />
      <Route
        path="/tutor/configuracoes"
        element={
          <AppShell>
            <SettingsPage />
          </AppShell>
        }
      />

      {/* Backwards-compatible redirects from flat routes to Tutor routes */}
      <Route path="/dashboard" element={<Navigate to="/tutor/dashboard" replace />} />
      <Route path="/medicamentos" element={<Navigate to="/tutor/medicamentos" replace />} />
      <Route path="/receitas" element={<Navigate to="/tutor/receitas" replace />} />
      <Route path="/consultas" element={<Navigate to="/tutor/consultas" replace />} />
      <Route path="/hidratacao" element={<Navigate to="/tutor/hidratacao" replace />} />
      <Route path="/relatorios" element={<Navigate to="/tutor/relatorios" replace />} />
      <Route path="/emergencia" element={<Navigate to="/tutor/emergencia" replace />} />
      <Route path="/whatsapp" element={<Navigate to="/tutor/whatsapp" replace />} />
      <Route path="/configuracoes" element={<Navigate to="/tutor/configuracoes" replace />} />

      <Route path="/login" element={<Navigate to={defaultRoute} replace />} />
      <Route path="*" element={<Navigate to={defaultRoute} replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AppProvider>
          <HashRouter>
            <AppRoutes />
          </HashRouter>
        </AppProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
