import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";

import { getCurrentUser, loginUser, registerUser } from "../api/auth";
import { AuthContext, type AuthContextValue, type AuthStatus } from "./AuthContext";
import {
  clearToken,
  getToken,
  onUnauthorized,
  setToken,
} from "./tokenStorage";

const CURRENT_USER_KEY = ["auth", "me"] as const;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setTokenState] = useState<string | null>(() => getToken());
  const [sessionExpired, setSessionExpired] = useState(false);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  // On load (and after login) ask the backend who the token belongs to.
  const { data: user, isPending } = useQuery({
    queryKey: [...CURRENT_USER_KEY, token],
    queryFn: getCurrentUser,
    enabled: Boolean(token),
    retry: false,
    staleTime: Infinity,
  });

  // The API client reports any 401 on an authenticated request here:
  // drop the session and send the user to the login page.
  useEffect(() => {
    return onUnauthorized(() => {
      const currentPath = window.location.pathname;

      setTokenState(null);
      setSessionExpired(true);
      queryClient.removeQueries({ queryKey: CURRENT_USER_KEY });
      navigate("/login", {
        replace: true,
        // Return the user to the page they were on once they log in again.
        state: { from: currentPath },
      });
    });
  }, [navigate, queryClient]);

  const login = useCallback(
    async (email: string, password: string) => {
      const { access_token } = await loginUser(email, password);

      setToken(access_token);
      // Load the user before updating state so protected pages do not
      // briefly show a loading screen after the redirect.
      await queryClient.fetchQuery({
        queryKey: [...CURRENT_USER_KEY, access_token],
        queryFn: getCurrentUser,
      });
      setTokenState(access_token);
      setSessionExpired(false);
    },
    [queryClient],
  );

  const register = useCallback(
    async (email: string, password: string) => {
      await registerUser(email, password);
      await login(email, password);
    },
    [login],
  );

  const logout = useCallback(() => {
    clearToken();
    setTokenState(null);
    setSessionExpired(false);
    // Remove every cached response so the next user never sees this one's data.
    queryClient.clear();
    navigate("/login", { replace: true });
  }, [navigate, queryClient]);

  let status: AuthStatus = "anonymous";

  if (token && user) {
    status = "authenticated";
  } else if (token && isPending) {
    status = "loading";
  }

  const value = useMemo<AuthContextValue>(
    () => ({
      user: user ?? null,
      status,
      sessionExpired,
      login,
      register,
      logout,
    }),
    [user, status, sessionExpired, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
