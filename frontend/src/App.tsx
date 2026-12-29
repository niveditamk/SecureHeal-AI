import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { SecureHealLoader } from "./components/branding/SecureHealLogo";
import { StudioLayout } from "./components/layout/StudioLayout";
import { ToastProvider } from "./components/ui/Primitives";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { LoginPage } from "./pages/auth/LoginPage";
import { OverviewPage } from "./pages/overview/OverviewPage";
import { ServicesDirectoryPage } from "./pages/services/ServicesDirectoryPage";
import { LiveMonitoringPage } from "./pages/monitoring/LiveMonitoringPage";
import { IncidentsPage } from "./pages/incidents/IncidentsPage";
import { IncidentInvestigationPage } from "./pages/investigation/IncidentInvestigationPage";
import { ExecutionTimelinePage } from "./pages/agents/ExecutionTimelinePage";
import { DependencyGraphPage, RootCausePage } from "./pages/knowledge/DependencyGraphPage";
import { RepairReviewPage } from "./pages/repairs/RepairReviewPage";
import { CandidateComparisonPage } from "./pages/repairs/CandidateComparisonPage";
import { DigitalTwinPage } from "./pages/digital-twin/DigitalTwinPage";
import { VerificationCenterPage } from "./pages/verification/VerificationCenterPage";
import { ApprovalCenterPage } from "./pages/approvals/ApprovalCenterPage";
import { DeploymentsPage } from "./pages/deployments/DeploymentsPage";
import { RecoveryPage } from "./pages/recovery/RecoveryPage";
import { KnowledgeMemoryPage } from "./pages/knowledge/KnowledgeMemoryPage";
import { ResearchAnalyticsPage } from "./pages/research/ResearchAnalyticsPage";
import {
  AuditLogsPage,
  NotificationsPage,
  SettingsAdminPage,
  UserManagementPage,
} from "./pages/administration/SettingsAdminPage";

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F7F3] dark:bg-[#161D1B]">
        <SecureHealLoader label="Initializing SecureHeal Operations Studio..." />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

export const App: React.FC = () => (
  <ToastProvider>
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <StudioLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<OverviewPage />} />
            <Route path="applications" element={<ServicesDirectoryPage />} />
            <Route path="monitoring" element={<LiveMonitoringPage />} />
            <Route path="incidents" element={<IncidentsPage />} />
            <Route path="incidents/:id" element={<IncidentInvestigationPage />} />
            <Route path="agents" element={<ExecutionTimelinePage />} />
            <Route path="root-causes" element={<RootCausePage />} />
            <Route path="knowledge-graph" element={<DependencyGraphPage />} />
            <Route path="repairs" element={<RepairReviewPage />} />
            <Route path="candidates" element={<CandidateComparisonPage />} />
            <Route path="digital-twin" element={<DigitalTwinPage />} />
            <Route path="verification" element={<VerificationCenterPage />} />
            <Route path="approvals" element={<ApprovalCenterPage />} />
            <Route path="deployments" element={<DeploymentsPage />} />
            <Route path="recovery" element={<RecoveryPage />} />
            <Route path="knowledge" element={<KnowledgeMemoryPage />} />
            <Route path="research" element={<ResearchAnalyticsPage />} />
            <Route path="audit" element={<AuditLogsPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="users" element={<UserManagementPage />} />
            <Route path="settings" element={<SettingsAdminPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  </ToastProvider>
);

export default App;
