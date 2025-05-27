
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

class ApiClient {
  private getAuthHeaders(): Record<string, string> {
    const token = localStorage.getItem('auth_token');
    return {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` })
    };
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${API_BASE_URL}${endpoint}`;
    
    const config: RequestInit = {
      headers: this.getAuthHeaders(),
      ...options
    };

    const response = await fetch(url, config);
    
    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Network error' }));
      throw new Error(error.error || `HTTP error! status: ${response.status}`);
    }

    return response.json();
  }

  // Auth methods
  async signUp(email: string, password: string, fullName: string) {
    return this.request('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, fullName })
    });
  }

  async signIn(email: string, password: string) {
    return this.request('/auth/signin', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
  }

  async signOut() {
    return this.request('/auth/signout', { method: 'POST' });
  }

  async validateSession() {
    return this.request('/auth/validate');
  }

  // Protein methods
  async getProteins() {
    return this.request('/proteins');
  }

  async createProtein(data: any) {
    return this.request('/proteins', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async updateProtein(id: string, data: any) {
    return this.request(`/proteins/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  }

  async deleteProtein(id: string) {
    return this.request(`/proteins/${id}`, { method: 'DELETE' });
  }

  // Ligand methods
  async getLigands() {
    return this.request('/ligands');
  }

  async createLigand(data: any) {
    return this.request('/ligands', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  // Job methods
  async getJobs() {
    return this.request('/jobs');
  }

  async createJob(data: any) {
    return this.request('/jobs', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async updateJobProgress(id: string, progress: number, status?: string) {
    return this.request(`/jobs/${id}/progress`, {
      method: 'PATCH',
      body: JSON.stringify({ progress, status })
    });
  }

  // Organization methods
  async getOrganizations() {
    return this.request('/organizations');
  }

  async createOrganization(data: any) {
    return this.request('/organizations', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }
}

export const apiClient = new ApiClient();
