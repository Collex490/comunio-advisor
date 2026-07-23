import { Navigate, Outlet } from "react-router-dom";
import { Loading } from "../components/States";
import { useAuth } from "./useAuth";

export function ProtectedRoute() {
  const { user, loading } = useAuth();
  if (loading) return <main className="page"><Loading /></main>;
  if (user?.mustChangePassword) return <Navigate to="/change-password" replace />;
  return user ? <Outlet /> : <Navigate to="/login" replace />;
}
