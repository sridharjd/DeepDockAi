
// Mock database implementation for browser environment
// This simulates MySQL operations using localStorage

export interface MockUser {
  id: string;
  email: string;
  password_hash: string;
  full_name?: string;
  avatar_url?: string;
  email_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface MockSession {
  id: string;
  user_id: string;
  token: string;
  expires_at: string;
  created_at: string;
}

class MockDatabase {
  private getTable<T>(tableName: string): T[] {
    const data = localStorage.getItem(`mock_db_${tableName}`);
    return data ? JSON.parse(data) : [];
  }

  private setTable<T>(tableName: string, data: T[]): void {
    localStorage.setItem(`mock_db_${tableName}`, JSON.stringify(data));
  }

  // Mock connection management
  async getConnection() {
    return {
      beginTransaction: async () => {},
      commit: async () => {},
      rollback: async () => {},
      release: () => {},
      execute: async <T = any>(query: string, params: any[] = []): Promise<[T[], any]> => {
        console.log('Mock SQL Query:', query, params);
        
        // Parse the query to determine the operation
        const lowerQuery = query.toLowerCase().trim();
        
        if (lowerQuery.startsWith('select')) {
          return this.handleSelect(query, params);
        } else if (lowerQuery.startsWith('insert')) {
          return this.handleInsert(query, params);
        } else if (lowerQuery.startsWith('delete')) {
          return this.handleDelete(query, params);
        } else if (lowerQuery.startsWith('update')) {
          return this.handleUpdate(query, params);
        }
        
        return [[] as T[], {}];
      }
    };
  }

  private async handleSelect<T = any>(query: string, params: any[]): Promise<[T[], any]> {
    const lowerQuery = query.toLowerCase();
    
    if (lowerQuery.includes('from users')) {
      const users = this.getTable<MockUser>('users');
      
      if (lowerQuery.includes('where email = ?')) {
        const email = params[0];
        const filtered = users.filter(user => user.email === email);
        return [filtered as T[], {}];
      } else if (lowerQuery.includes('where id = ?')) {
        const id = params[0];
        const filtered = users.filter(user => user.id === id);
        return [filtered as T[], {}];
      }
      
      return [users as T[], {}];
    }
    
    if (lowerQuery.includes('from user_sessions')) {
      const sessions = this.getTable<MockSession>('user_sessions');
      const users = this.getTable<MockUser>('users');
      
      if (lowerQuery.includes('join users')) {
        const token = params[0];
        const session = sessions.find(s => s.token === token && new Date(s.expires_at) > new Date());
        
        if (session) {
          const user = users.find(u => u.id === session.user_id);
          if (user) {
            const result = {
              id: user.id,
              email: user.email,
              full_name: user.full_name,
              avatar_url: user.avatar_url,
              email_verified: user.email_verified,
              created_at: user.created_at,
              updated_at: user.updated_at
            };
            return [[result] as T[], {}];
          }
        }
      }
      
      return [[] as T[], {}];
    }
    
    if (lowerQuery.includes('from organizations')) {
      // Mock organization queries
      return [[] as T[], {}];
    }
    
    return [[] as T[], {}];
  }

  private async handleInsert(query: string, params: any[]): Promise<[any[], any]> {
    const lowerQuery = query.toLowerCase();
    
    if (lowerQuery.includes('into users')) {
      const users = this.getTable<MockUser>('users');
      const newUser: MockUser = {
        id: params[0],
        email: params[1],
        password_hash: params[2],
        full_name: params[3],
        avatar_url: undefined,
        email_verified: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      users.push(newUser);
      this.setTable('users', users);
      return [[], {}];
    }
    
    if (lowerQuery.includes('into user_sessions')) {
      const sessions = this.getTable<MockSession>('user_sessions');
      const newSession: MockSession = {
        id: params[0],
        user_id: params[1],
        token: params[2],
        expires_at: params[3] instanceof Date ? params[3].toISOString() : params[3],
        created_at: new Date().toISOString()
      };
      sessions.push(newSession);
      this.setTable('user_sessions', sessions);
      return [[], {}];
    }
    
    if (lowerQuery.includes('into profiles')) {
      // Mock profile creation - just log it for now
      console.log('Mock: Created profile', params);
      return [[], {}];
    }
    
    return [[], {}];
  }

  private async handleDelete(query: string, params: any[]): Promise<[any[], any]> {
    const lowerQuery = query.toLowerCase();
    
    if (lowerQuery.includes('from user_sessions')) {
      const sessions = this.getTable<MockSession>('user_sessions');
      
      if (lowerQuery.includes('where token = ?')) {
        const token = params[0];
        const filtered = sessions.filter(s => s.token !== token);
        this.setTable('user_sessions', filtered);
      } else if (lowerQuery.includes('where expires_at <')) {
        const filtered = sessions.filter(s => new Date(s.expires_at) > new Date());
        this.setTable('user_sessions', filtered);
      }
      
      return [[], {}];
    }
    
    return [[], {}];
  }

  private async handleUpdate(query: string, params: any[]): Promise<[any[], any]> {
    // Mock update operations
    console.log('Mock: Update query', query, params);
    return [[], {}];
  }
}

export const mockDb = new MockDatabase();
