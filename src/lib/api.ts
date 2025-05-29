
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

interface RequestOptions extends RequestInit {
  responseType?: 'json' | 'blob' | 'text';
}

class ApiClient {
  private getAuthHeaders(): Record<string, string> {
    const token = localStorage.getItem('auth_token');
    return {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    };
  }

  public async request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
    const url = `${API_BASE_URL}${endpoint}`;
    
    const config: RequestInit = {
      headers: this.getAuthHeaders(),
      ...options,
    };

    const response = await fetch(url, config);
    
    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Network error' }));
      throw new Error(error.error || `HTTP error! status: ${response.status}`);
    }

    const responseType = options.responseType || 'json';
    if (responseType === 'blob') {
      return response.blob() as Promise<T>;
    } else if (responseType === 'text') {
      return response.text() as Promise<T>;
    } else {
      return response.json();
    }
  }

  // Auth methods
  async signUp(email: string, password: string, fullName: string) {
    return this.request<{ user: any; session: any }>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, fullName }),
    });
  }

  async signIn(email: string, password: string) {
    return this.request<{ user: any; session: any }>('/auth/signin', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  }

  async signOut() {
    return this.request<void>('/auth/signout', { method: 'POST' });
  }

  async validateSession() {
    return this.request<{ user: any }>('/auth/validate');
  }

  // Protein methods
  async getProteins() {
    return this.request<any[]>('/proteins');
  }

  async createProtein(data: any) {
    return this.request<any>('/proteins', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateProtein(id: string, data: any) {
    return this.request<any>(`/proteins/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteProtein(id: string) {
    return this.request<void>(`/proteins/${id}`, { method: 'DELETE' });
  }

  // Ligand methods
  async getLigands() {
    return this.request<any[]>('/ligands');
  }

  async createLigand(data: any) {
    return this.request<any>('/ligands', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateLigand(id: string, data: any) {
    return this.request<any>(`/ligands/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteLigand(id: string) {
    return this.request<void>(`/ligands/${id}`, { method: 'DELETE' });
  }

  async fetchLigandFromPubChem(cid: string, name?: string) {
    return this.request<any>(`/ligands/fetchPubChem/${cid}`, {
      method: 'GET',
      ...(name && { 
        headers: { 
          ...this.getAuthHeaders(),
          'X-Ligand-Name': name 
        }
      })
    });
  }

  async processLigands(ligand_ids: string[], filters?: any, preparation_settings?: any) {
    return this.request<any>('/ligands/process', {
      method: 'POST',
      body: JSON.stringify({ ligand_ids, filters, preparation_settings }),
    });
  }

  async calculateMolecularProperties(ligand_ids: string[]) {
    return this.request<any>('/ligands/calculate-properties', {
      method: 'POST',
      body: JSON.stringify({ ligand_ids }),
    });
  }

  // Job methods
  async getJobs() {
    return this.request<any[]>('/jobs');
  }

  async createJob(data: any) {
    return this.request<any>('/jobs', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateJobProgress(id: string, progress: number, status?: string) {
    return this.request<any>(`/jobs/${id}/progress`, {
      method: 'PATCH',
      body: JSON.stringify({ progress, status }),
    });
  }

  // Organization methods
  async getOrganizations() {
    return this.request<any[]>('/organizations');
  }

  async createOrganization(data: any) {
    return this.request<any>('/organizations', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }
}

export const apiClient = new ApiClient();
