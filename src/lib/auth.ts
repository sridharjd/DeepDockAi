
import bcrypt from 'bcryptjs';
import { db } from './mysql';
import { v4 as uuidv4 } from 'uuid';
import { RowDataPacket } from 'mysql2';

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
  static async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, 12);
  }

  static async verifyPassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  static generateToken(): string {
    return uuidv4() + '-' + Date.now().toString(36);
  }

  static async signUp(email: string, password: string, fullName?: string): Promise<{ user: User; session: Session }> {
    const connection = await db.getConnection();
    
    try {
      await connection.beginTransaction();
      
      // Check if user already exists
      const [existingUsers] = await connection.execute<RowDataPacket[]>(
        'SELECT id FROM users WHERE email = ?',
        [email]
      );
      
      if (existingUsers.length > 0) {
        throw new Error('User already exists');
      }
      
      const userId = uuidv4();
      const passwordHash = await this.hashPassword(password);
      
      // Create user
      await connection.execute(
        'INSERT INTO users (id, email, password_hash, full_name) VALUES (?, ?, ?, ?)',
        [userId, email, passwordHash, fullName]
      );
      
      // Create profile
      await connection.execute(
        'INSERT INTO profiles (id, email, full_name) VALUES (?, ?, ?)',
        [userId, email, fullName]
      );
      
      // Create session
      const token = this.generateToken();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
      
      await connection.execute(
        'INSERT INTO user_sessions (id, user_id, token, expires_at) VALUES (?, ?, ?, ?)',
        [uuidv4(), userId, token, expiresAt]
      );
      
      await connection.commit();
      
      const [users] = await connection.execute<RowDataPacket[]>(
        'SELECT id, email, full_name, avatar_url, email_verified, created_at, updated_at FROM users WHERE id = ?',
        [userId]
      );
      
      const user = users[0] as User;
      const session = {
        id: uuidv4(),
        user_id: userId,
        token,
        expires_at: expiresAt.toISOString(),
        created_at: new Date().toISOString()
      };
      
      return { user, session };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  static async signIn(email: string, password: string): Promise<{ user: User; session: Session }> {
    const connection = await db.getConnection();
    
    try {
      const [users] = await connection.execute<RowDataPacket[]>(
        'SELECT id, email, password_hash, full_name, avatar_url, email_verified, created_at, updated_at FROM users WHERE email = ?',
        [email]
      );
      
      const user = users[0] as any;
      if (!user) {
        throw new Error('Invalid credentials');
      }
      
      const isValidPassword = await this.verifyPassword(password, user.password_hash);
      if (!isValidPassword) {
        throw new Error('Invalid credentials');
      }
      
      // Clean up expired sessions
      await connection.execute(
        'DELETE FROM user_sessions WHERE expires_at < NOW()'
      );
      
      // Create new session
      const token = this.generateToken();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
      const sessionId = uuidv4();
      
      await connection.execute(
        'INSERT INTO user_sessions (id, user_id, token, expires_at) VALUES (?, ?, ?, ?)',
        [sessionId, user.id, token, expiresAt]
      );
      
      const session = {
        id: sessionId,
        user_id: user.id,
        token,
        expires_at: expiresAt.toISOString(),
        created_at: new Date().toISOString()
      };
      
      // Remove password hash from user object
      delete user.password_hash;
      
      return { user, session };
    } finally {
      connection.release();
    }
  }

  static async validateSession(token: string): Promise<User | null> {
    const connection = await db.getConnection();
    
    try {
      const [sessions] = await connection.execute<RowDataPacket[]>(`
        SELECT u.id, u.email, u.full_name, u.avatar_url, u.email_verified, u.created_at, u.updated_at
        FROM user_sessions s
        JOIN users u ON s.user_id = u.id
        WHERE s.token = ? AND s.expires_at > NOW()
      `, [token]);
      
      const session = sessions[0] as User;
      return session || null;
    } finally {
      connection.release();
    }
  }

  static async signOut(token: string): Promise<void> {
    const connection = await db.getConnection();
    
    try {
      await connection.execute(
        'DELETE FROM user_sessions WHERE token = ?',
        [token]
      );
    } finally {
      connection.release();
    }
  }
}
