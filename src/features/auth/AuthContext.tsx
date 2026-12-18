import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, getStoredUser, storeUser } from '../../api/client';
import type { User } from '../../types';

interface AuthState {
  user: User | null;
  setUser: (user: User | null) => void;
  signOut: () => Promise<void>;
  loading: boolean;
  authError: string;
}

const Ctx = createContext<AuthState>({
  user: null,
  setUser: () => {},
  signOut: async () => {},
  loading: false,
  authError: '',
});
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(getStoredUser);

  useEffect(() => {
    const clearExpiredSession = () => {
      storeUser(null);
      setUserState(null);
    };
    const syncRefreshedUser = () => {
      setUserState(getStoredUser());
    };
    window.addEventListener('g4lms:unauthorized', clearExpiredSession);
    window.addEventListener('g4lms:user-updated', syncRefreshedUser);
    return () => {
      window.removeEventListener('g4lms:unauthorized', clearExpiredSession);
      window.removeEventListener('g4lms:user-updated', syncRefreshedUser);
    };
  }, []);

  const setUser = (nextUser: User | null) => {
    setUserState(nextUser);
    try {
      storeUser(nextUser);
    } catch (error) {
      console.error('Unable to persist the signed-in user:', error);
    }
  };

  const signOut = async () => {
    try {
      await api.logout();
    } finally {
      setUser(null);
    }
  };

  return (
    <Ctx.Provider value={{ user, setUser, signOut, loading: false, authError: '' }}>
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);
