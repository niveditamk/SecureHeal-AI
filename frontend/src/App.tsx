import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { LoginPage } from "./pages/LoginPage";
import {
  ApplicationManagementPage,
  LiveMonitoringPage,
  OverviewDashboardPage,
} from "./pages/OverviewAndMonitoringPages";
import {
  AgentActivityPage,
  IncidentCenterPage,
  IncidentDetailsPage,
  KnowledgeGraphPage,
  RootCauseAnalysisPage,
} from "./pages/IncidentsAndAnalysisPages";
import {
  CandidateComparisonPage,
  DeploymentCenterPage,
  DigitalTwinPage,
  HumanApprovalCenterPage,
  RecoveryAndRollbackPage,
  RepairCenterPage,
  VerificationCenterPage,
} from "./pages/RepairAndGovernancePages";
import {
  AuditLogsPage,
  KnowledgeMemoryPage,
  NotificationsPage,
  ResearchAnalyticsPage,
  SettingsPage,
  UserManagementPage,
} from "./pages/KnowledgeResearchAdminPages";

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">Loading SecureHeal-AI...</div>;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

export const App: React.FC = () => (
  <AuthProvider>
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route index element={<OverviewDashboardPage />} />
          <Route path="applications" element={<ApplicationManagementPage />} />
          <Route path="monitoring" element={<LiveMonitoringPage />} />
          <Route path="incidents" element={<IncidentCenterPage />} />
          <Route path="incidents/:id" element={<IncidentDetailsPage />} />
          <Route path="agents" element={<AgentActivityPage />} />
          <Route path="root-causes" element={<RootCauseAnalysisPage />} />
          <Route path="knowledge-graph" element={<KnowledgeGraphPage />} />
          <Route path="repairs" element={<RepairCenterPage />} />
          <Route path="candidates" element={<CandidateComparisonPage />} />
          <Route path="digital-twin" element={<DigitalTwinPage />} />
          <Route path="verification" element={<VerificationCenterPage />} />
          <Route path="approvals" element={<HumanApprovalCenterPage />} />
          <Route path="deployments" element={<DeploymentCenterPage />} />
          <Route path="recovery" element={<RecoveryAndRollbackPage />} />
          <Route path="knowledge" element={<KnowledgeMemoryPage />} />
          <Route path="research" element={<ResearchAnalyticsPage />} />
          <Route path="audit" element={<AuditLogsPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="users" element={<UserManagementPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </AuthProvider>
);

export default App;
