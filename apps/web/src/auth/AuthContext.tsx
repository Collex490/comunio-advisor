import {
  AuthSessionResponseSchema,
  AuthSuccessResponseSchema,
  ChangeOwnPasswordRequestSchema,
  CompleteInviteRegistrationRequestSchema,
  LogoutResponseSchema,
  type ChangeOwnPasswordRequest,
  type LoginRequest,
  type CompleteInviteRegistrationRequest,
  type RegisterRequest,
  type UserSummary
} from "@comunio/contracts";
import { createContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { fetchApi } from "../api/client";

export type AuthContextValue = {
  user: UserSummary | null;
  loading: boolean;
  login(input: LoginRequest): Promise<void>;
  register(input: RegisterRequest): Promise<void>;
  registerWithInvite(input: CompleteInviteRegistrationRequest): Promise<void>;
  changePassword(input: ChangeOwnPasswordRequest): Promise<void>;
  logout(): Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchApi("/auth/session", AuthSessionResponseSchema)
      .then((result) => setUser(result.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    loading,
    async login(input) {
      const result = await fetchApi("/auth/login", AuthSuccessResponseSchema, {
        method: "POST",
        body: JSON.stringify(input)
      });
      setUser(result.user);
    },
    async registerWithInvite(input) {
      const result = await fetchApi("/auth/invites/register", AuthSuccessResponseSchema, {
        method: "POST",
        body: JSON.stringify(CompleteInviteRegistrationRequestSchema.parse(input))
      });
      setUser(result.user);
    },
    async changePassword(input) {
      const result = await fetchApi("/auth/change-password", AuthSuccessResponseSchema, {
        method: "POST",
        body: JSON.stringify(ChangeOwnPasswordRequestSchema.parse(input))
      });
      setUser(result.user);
    },
    async register(input) {
      const result = await fetchApi("/auth/register", AuthSuccessResponseSchema, {
        method: "POST",
        body: JSON.stringify(input)
      });
      setUser(result.user);
    },
    async logout() {
      await fetchApi("/auth/logout", LogoutResponseSchema, { method: "POST" });
      setUser(null);
    }
  }), [loading, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
