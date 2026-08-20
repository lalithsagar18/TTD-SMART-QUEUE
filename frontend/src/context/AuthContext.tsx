import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

export interface User {
  id: string | number;
  full_name: string;
  mobile_number: string;
  email?: string;
  role: 'DEVOTEE' | 'STAFF' | 'ADMIN';
  preferred_language: 'en' | 'te';
  is_active: boolean;
  created_at: string;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  loading: boolean;
  loginMobile: (mobile: string, pass: string) => Promise<void>;
  loginEmail: (email: string, pass: string) => Promise<void>;
  register: (payload: any) => Promise<void>;
  updateProfile: (name: string, email: string, lang: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchUserProfile = async () => {
    try {
      const res = await api.get('/auth/me');
      setUser(res.data);
    } catch (e) {
      logout();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const token = localStorage.getItem('ttd_access_token');
    if (token) {
      fetchUserProfile();
    } else {
      setLoading(false);
    }
  }, []);

  const loginMobile = async (mobile: string, pass: string) => {
    setLoading(true);
    try {
      const res = await api.post('/auth/login/mobile', { mobile_number: mobile, password: pass });
      localStorage.setItem('ttd_access_token', res.data.access_token);
      localStorage.setItem('ttd_refresh_token', res.data.refresh_token);
      await fetchUserProfile();
    } catch (e: any) {
      setLoading(false);
      throw new Error(e.response?.data?.detail || 'Mobile login failed');
    }
  };

  const loginEmail = async (email: string, pass: string) => {
    setLoading(true);
    try {
      const res = await api.post('/auth/login/email', { email, password: pass });
      localStorage.setItem('ttd_access_token', res.data.access_token);
      localStorage.setItem('ttd_refresh_token', res.data.refresh_token);
      await fetchUserProfile();
    } catch (e: any) {
      setLoading(false);
      throw new Error(e.response?.data?.detail || 'Email login failed');
    }
  };

  const register = async (payload: any) => {
    try {
      await api.post('/auth/register', payload);
    } catch (e: any) {
      throw new Error(e.response?.data?.detail || 'Registration failed');
    }
  };

  const updateProfile = async (name: string, email: string, lang: string) => {
    try {
      const res = await api.put('/auth/me', {
        full_name: name,
        email,
        preferred_language: lang
      });
      setUser(res.data);
    } catch (e: any) {
      throw new Error(e.response?.data?.detail || 'Profile update failed');
    }
  };

  const logout = () => {
    localStorage.removeItem('ttd_access_token');
    localStorage.removeItem('ttd_refresh_token');
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        loading,
        loginMobile,
        loginEmail,
        register,
        updateProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
