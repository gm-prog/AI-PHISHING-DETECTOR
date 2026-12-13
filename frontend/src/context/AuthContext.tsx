import React, { createContext, useContext, useState, useEffect } from "react";
import type { User, AuthState } from "../types";
import {
  buildAuthRequestInit,
  buildCsrfHeaders,
  CSRF_COOKIE_NAME,
  getCookie,
} from "./csrfHeaders.js";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

interface AuthContextType extends AuthState {
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  register: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  authFetch: (url: string, options?: RequestInit) => Promise<Response>;
  isAuthModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

async function ensureCsrfCookie(): Promise<void> {
  if (getCookie(CSRF_COOKIE_NAME)) return;
  await fetch(`${API_BASE_URL}/api/health`, { credentials: "include" });
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);

  useEffect(() => {
    const fetchMe = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/me`, {
          credentials: "include",
        });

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
      const res = await fetch(
        `${API_BASE_URL}/api/auth/login`,
        buildAuthRequestInit({ email, password }),
      );

      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.detail || "Authentication failed" };
      }

      setUser(data.user);
      setIsAuthModalOpen(false);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || "Network error connecting to auth service." };
    }
  };

  const register = async (email: string, password: string) => {
    try {
      await ensureCsrfCookie();
      // The request init is passed to fetch as a whole, so its Headers instance
      // reaches fetch untouched. Spreading a Headers object into an object
      // literal would silently drop X-CSRF-Token: Headers entries are not
      // enumerable own properties. buildAuthRequestInit keeps Content-Type:
      // application/json and X-CSRF-Token together in one place.
      const res = await fetch(
        `${API_BASE_URL}/api/auth/register`,
        buildAuthRequestInit({ email, password }),
      );

      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.detail || "Registration failed" };
      }

      setUser(data.user);
      setIsAuthModalOpen(false);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || "Network error connecting to auth service." };
    }
  };

  const logout = async () => {
    try {
      await fetch(`${API_BASE_URL}/api/auth/logout`, {
        method: "POST",
        credentials: "include",
        headers: buildCsrfHeaders({ method: "POST" }),
      });
    } finally {
      setUser(null);
    }
  };

  const authFetch = async (url: string, options: RequestInit = {}) => {
    return fetch(url, {
      ...options,
      credentials: "include",
      headers: buildCsrfHeaders(options),
    });
  };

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
        openAuthModal: () => setIsAuthModalOpen(true),
        closeAuthModal: () => setIsAuthModalOpen(false),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
