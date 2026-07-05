import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react';
import type { User } from '../types';
import * as api from '../api/client';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem('auth_token')
  );
  const [isLoading, setIsLoading] = useState(true);

  // On mount, try to fetch the current user if we have a token
  useEffect(() => {
    if (!token) {
      setIsLoading(false);
      return;
    }

    api
      .getMe()
      .then(setUser)
      .catch((error) => {
        // Only log out if it's a true authentication failure
        if (error.response?.status === 401 || error.response?.status === 403) {
          localStorage.removeItem('auth_token');
          setToken(null);
        } else {
          // It's a network error or server error, don't clear the token!
          console.error("Failed to fetch user profile, but token might still be valid", error);
        }
      })
      .finally(() => setIsLoading(false));
  }, [token]);

  const login = useCallback(async (email: string, password: string) => {
    const response = await api.login(email, password);
    localStorage.setItem('auth_token', response.access_token);
    setToken(response.access_token);
    // Fetch the user details immediately using the new token
    const userData = await api.getMe();
    setUser(userData);
  }, []);

  const signup = useCallback(async (email: string, password: string) => {
    const response = await api.signup(email, password);
    localStorage.setItem('auth_token', response.access_token);
    setToken(response.access_token);
    // Fetch the user details immediately using the new token
    const userData = await api.getMe();
    setUser(userData);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('auth_token');
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated: !!user,
        login,
        signup,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
