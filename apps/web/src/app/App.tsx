import { Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "../auth/ProtectedRoute";
import { ComunioAppLayout } from "../components/ComunioAppLayout";
import { Layout } from "../components/Layout";
import { AdvisorDashboardPage } from "../pages/AdvisorDashboardPage";
import { ComunioSettingsPage } from "../pages/ComunioSettingsPage";
import { ComunioSquadPage } from "../pages/ComunioSquadPage";
import { ComunioTransferPage } from "../pages/ComunioTransferPage";
import { HistoryPage } from "../pages/HistoryPage";
import { HomePage } from "../pages/HomePage";
import { LineupPage } from "../pages/LineupPage";
import { LoginPage } from "../pages/LoginPage";
import { LocalPlayerPage } from "../pages/LocalPlayerPage";
import { MirrorPage } from "../pages/MirrorPage";
import { NotificationsPage } from "../pages/NotificationsPage";
import { RegisterPage } from "../pages/RegisterPage";
import { InviteRegisterPage } from "../pages/InviteRegisterPage";
import { AdminDashboardPage, AdminInvitesPage, AdminSystemPage, AdminUsersPage } from "../pages/AdminPages";
import { ChangePasswordPage } from "../pages/ChangePasswordPage";
import { ClubProfilePage } from "../pages/ClubProfilePage";
import { PublicClubPage } from "../pages/PublicClubPage";
import { LeagueClubsPage } from "../pages/LeagueClubsPage";
import { MediaWorldPage } from "../pages/MediaWorldPage";

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}><Route path="/" element={<HomePage />} /></Route>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/invite/:token" element={<InviteRegisterPage />} />
      <Route path="/change-password" element={<ChangePasswordPage />} />
      <Route path="/clubs/:slug" element={<PublicClubPage />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/mirror" element={<MirrorPage />} />
        <Route element={<ComunioAppLayout />}>
          <Route path="/dashboard" element={<AdvisorDashboardPage />} />
          <Route path="/squad" element={<ComunioSquadPage />} />
          <Route path="/transfer-market" element={<ComunioTransferPage />} />
          <Route path="/lineup" element={<LineupPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/league/clubs" element={<LeagueClubsPage />} />
          <Route path="/media" element={<MediaWorldPage />} />
          <Route path="/media/archive" element={<MediaWorldPage archive />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/players/:playerId" element={<LocalPlayerPage />} />
          <Route path="/settings/comunio" element={<ComunioSettingsPage />} />
          <Route path="/settings/club" element={<ClubProfilePage />} />
          <Route path="/admin" element={<AdminDashboardPage />} />
          <Route path="/admin/users" element={<AdminUsersPage />} />
          <Route path="/admin/invites" element={<AdminInvitesPage />} />
          <Route path="/admin/system" element={<AdminSystemPage />} />
          <Route path="/comunio" element={<Navigate to="/settings/comunio" replace />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
