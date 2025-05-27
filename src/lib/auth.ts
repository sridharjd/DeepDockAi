
import { apiClient } from './api';

export interface User {
  id: string;
  email: string;
  full_name?: string;
  avatar_url?: string;
  email_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface Session {
  id: string;
  user_id: string;
  token: string;
  expires_at: string;
  created_at: string;
}

export class AuthService {
  static async signUp(email: string, password: string, fullName?: string): Promise<{ user: User; session: Session }> {
    const response = await apiClient.signUp(email, password, fullName || '');
    return {
      user: response.user,
      session: response.session
    };
  }

  static async signIn(email: string, password: string): Promise<{ user: User; session: Session }> {
    const response = await apiClient.signIn(email, password);
    return {
      user: response.user,
      session: response.session
    };
  }

  static async validateSession(token: string): Promise<User | null> {
    try {
      const response = await apiClient.validateSession();
      return response.user || null;
    } catch (error) {
      return null;
    }
  }

  static async signOut(): Promise<void> {
    await apiClient.signOut();
  }
}
