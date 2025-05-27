
// Mock database that simulates MySQL structure
// In production, replace this with actual backend API calls

interface MockConnection {
  execute: (query: string, params?: any[]) => Promise<any[]>;
  beginTransaction: () => Promise<void>;
  commit: () => Promise<void>;
  rollback: () => Promise<void>;
  release: () => void;
}

class MockDatabase {
  private data: { [table: string]: any[] } = {
    users: [],
    profiles: [],
    user_sessions: [],
    organizations: [],
    organization_members: [],
    proteins: [],
    ligands: [],
    jobs: [],
    job_results: [],
    api_keys: []
  };

  private transactionData: { [table: string]: any[] } | null = null;

  async getConnection(): Promise<MockConnection> {
    console.log('Mock: Getting database connection');
    
    const connection: MockConnection = {
      execute: async (query: string, params: any[] = []) => {
        console.log('Mock SQL:', query, 'Params:', params);
        
        // Simulate SQL execution
        const lowerQuery = query.toLowerCase().trim();
        
        if (lowerQuery.startsWith('select')) {
          return this.handleSelect(query, params);
        } else if (lowerQuery.startsWith('insert')) {
          return this.handleInsert(query, params);
        } else if (lowerQuery.startsWith('update')) {
          return this.handleUpdate(query, params);
        } else if (lowerQuery.startsWith('delete')) {
          return this.handleDelete(query, params);
        }
        
        return [[]];
      },
      
      beginTransaction: async () => {
        console.log('Mock: Beginning transaction');
        this.transactionData = JSON.parse(JSON.stringify(this.data));
      },
      
      commit: async () => {
        console.log('Mock: Committing transaction');
        this.transactionData = null;
      },
      
      rollback: async () => {
        console.log('Mock: Rolling back transaction');
        if (this.transactionData) {
          this.data = this.transactionData;
          this.transactionData = null;
        }
      },
      
      release: () => {
        console.log('Mock: Releasing connection');
      }
    };
    
    return connection;
  }

  private getCurrentData() {
    return this.transactionData || this.data;
  }

  private handleSelect(query: string, params: any[]): Promise<any[]> {
    const data = this.getCurrentData();
    
    // Simple mock implementation for common queries
    if (query.includes('FROM users WHERE email = ?')) {
      const email = params[0];
      const users = data.users.filter((u: any) => u.email === email);
      return Promise.resolve([users]);
    }
    
    if (query.includes('FROM users WHERE id = ?')) {
      const id = params[0];
      const users = data.users.filter((u: any) => u.id === id);
      return Promise.resolve([users]);
    }
    
    if (query.includes('FROM user_sessions') && query.includes('JOIN users')) {
      const token = params[0];
      const session = data.user_sessions.find((s: any) => s.token === token);
      if (session) {
        const user = data.users.find((u: any) => u.id === session.user_id);
        if (user) {
          return Promise.resolve([[user]]);
        }
      }
      return Promise.resolve([[]]);
    }
    
    // Default empty result
    return Promise.resolve([[]]);
  }

  private handleInsert(query: string, params: any[]): Promise<any[]> {
    const data = this.getCurrentData();
    
    if (query.includes('INTO users')) {
      const [id, email, password_hash, full_name] = params;
      const user = {
        id,
        email,
        password_hash,
        full_name,
        avatar_url: null,
        email_verified: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      data.users.push(user);
    }
    
    if (query.includes('INTO profiles')) {
      const [id, email, full_name] = params;
      const profile = {
        id,
        email,
        full_name,
        avatar_url: null,
        organization_role: 'member',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      data.profiles.push(profile);
    }
    
    if (query.includes('INTO user_sessions')) {
      const [id, user_id, token, expires_at] = params;
      const session = {
        id,
        user_id,
        token,
        expires_at: expires_at instanceof Date ? expires_at.toISOString() : expires_at,
        created_at: new Date().toISOString()
      };
      data.user_sessions.push(session);
    }
    
    return Promise.resolve([[]]);
  }

  private handleUpdate(query: string, params: any[]): Promise<any[]> {
    // Mock update implementation
    console.log('Mock: Update query', query, params);
    return Promise.resolve([[]]);
  }

  private handleDelete(query: string, params: any[]): Promise<any[]> {
    const data = this.getCurrentData();
    
    if (query.includes('FROM user_sessions WHERE expires_at < NOW()')) {
      const now = new Date().toISOString();
      data.user_sessions = data.user_sessions.filter((s: any) => s.expires_at > now);
    }
    
    if (query.includes('FROM user_sessions WHERE token = ?')) {
      const token = params[0];
      data.user_sessions = data.user_sessions.filter((s: any) => s.token !== token);
    }
    
    return Promise.resolve([[]]);
  }
}

export const mockDb = new MockDatabase();
