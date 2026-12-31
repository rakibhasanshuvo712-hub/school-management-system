import React, { createContext, useContext } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from './api';

export type UserRole = 'ADMIN' | 'TEACHER' | 'STUDENT';

export interface SessionUser {
  id: string;
  username: string;
  email: string | null;
  name: string;
  role: UserRole;
  emailVerifiedAt: string | null;
  mustChangePassword: boolean;
  studentId: string | null;
  studentCode: string | null;
  teacherId: string | null;
  employeeCode: string | null;
  photoUrl?: string | null;
}

interface AuthContextValue {
  user: SessionUser | null;
  emailConfigured: boolean;
  isLoading: boolean;
  refetch: () => Promise<unknown>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      try {
        return await apiRequest<{ success: true; user: SessionUser; emailConfigured: boolean }>(
          '/auth/me'
        );
      } catch {
        return null;
      }
    },
    staleTime: 60 * 1000,
    retry: false,
  });

  const logout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } finally {
      queryClient.clear();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user: data?.user ?? null,
        emailConfigured: data?.emailConfigured ?? false,
        isLoading,
        refetch,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
