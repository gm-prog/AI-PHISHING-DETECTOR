import React, { useCallback, useState, useEffect } from "react";
import type { User } from "../types";
import { AuthContext } from "./authContextDefinition";
import {
  API_PATHS,
  buildAuthRequestInit,
  buildCsrfHeaders,
  buildSameOriginRequestInit,
  getCookie,
  CSRF_COOKIE_NAME,
} from "./csrfHeaders.js";

/**
 * Bootstrap the double-submit CSRF cookie.
 *
 * The backend's `csrf_protection` middleware sets `sentinel_csrf` on any request
 * that does not already carry one, so a same-origin GET is enough. No backend
 * origin is involved: this is a relative path, proxied by the app's own origin.
 */
async function ensureCsrfCookie(): Promise<void> {
  if (getCookie(CSRF_COOKIE_NAME)) return;
  await fetch(API_PATHS.health, { credentials: "include" });
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);

  useEffect(() => {
    const fetchMe = async () => {
      try {
        const res = await fetch(API_PATHS.me, { credentials: "include" });

        if (res.ok) {
          setUser(await res.json());
        } else {
          setUser(null);
        }
      } catch {
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    };

    fetchMe();
  }, []);

  const login = async (email: string, password: string) => {
    try {
      await ensureCsrfCookie();
      // The request init is passed to fetch as a whole, so its Headers instance
      // reaches fetch untouched. Spreading a Headers object into an object
      // literal would silently drop X-CSRF-Token: Headers entries are not
      // enumerable own properties. buildAuthRequestInit keeps Content-Type:
      // application/json and X-CSRF-Token together in one place.
      const res = await fetch(API_PATHS.login, buildAuthRequestInit({ email, password }));

      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.detail || "Authentication failed" };
      }

      setUser(data.user);
      setIsAuthModalOpen(false);
      return { success: true };
    } catch (err: unknown) {
      return { success: false, error: getErrorMessage(err, "Network error connecting to auth service.") };
    }
  };

  const register = async (email: string, password: string) => {
    try {
      await ensureCsrfCookie();
      const res = await fetch(API_PATHS.register, buildAuthRequestInit({ email, password }));

      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.detail || "Registration failed" };
      }

      setUser(data.user);
      setIsAuthModalOpen(false);
      return { success: true };
    } catch (err: unknown) {
      return { success: false, error: getErrorMessage(err, "Network error connecting to auth service.") };
    }
  };

  const logout = async () => {
    try {
      await fetch(API_PATHS.logout, buildSameOriginRequestInit({ method: "POST" }));
    } finally {
      setUser(null);
    }
  };

  /**
   * Same-origin fetch for authenticated API calls.
   *
   * `url` is always a relative `/api/...` path; a browser never receives the
   * backend hostname.
   */
  const authFetch = useCallback(async (url: string, options: RequestInit = {}) => {
    const method = String(options.method || "GET").toUpperCase();
    return fetch(url, {
      ...options,
      credentials: "include",
      headers: buildCsrfHeaders({ ...options, method }),
    });
  }, []);

  const openAuthModal = useCallback(() => setIsAuthModalOpen(true), []);
  const closeAuthModal = useCallback(() => setIsAuthModalOpen(false), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        register,
        logout,
        authFetch,
        isAuthModalOpen,
        openAuthModal,
        closeAuthModal,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

