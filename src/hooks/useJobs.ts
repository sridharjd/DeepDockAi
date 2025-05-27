
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { mockDb } from '@/lib/mockDatabase';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';

export interface Job {
  id: string;
  name: string;
  description?: string;
  job_type: 'docking' | 'screening' | 'optimization';
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  protein_id?: string;
  ligand_id?: string;
  docking_settings: any;
  result_file_path?: string;
  result_file_url?: string;
  binding_affinity?: number;
  error_message?: string;
  started_at?: string;
  completed_at?: string;
  created_by: string;
  organization_id?: string;
  created_at: string;
  updated_at: string;
}

export const useJobs = () => {
  const { user } = useAuth();
  
  return useQuery({
    queryKey: ['jobs', user?.id],
    queryFn: async () => {
      if (!user) throw new Error('User not authenticated');
      
      // Mock implementation - return empty array for now
      console.log('Mock: Fetching jobs for user', user.id);
      return [];
    },
    enabled: !!user,
  });
};

export const useCreateJob = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async (job: Omit<Job, 'id' | 'created_by' | 'created_at' | 'updated_at' | 'status' | 'progress'>) => {
      if (!user) throw new Error('User not authenticated');
      
      // Mock implementation
      console.log('Mock: Creating job', job);
      
      const newJob = {
        id: crypto.randomUUID(),
        ...job,
        status: 'queued' as const,
        progress: 0,
        created_by: user.id,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      
      return newJob;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      toast({
        title: "Success",
        description: "Job created successfully (mock)",
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to create job",
      });
    },
  });
};

export const useUpdateJobProgress = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ jobId, progress, status }: { jobId: string; progress: number; status?: string }) => {
      // Mock implementation
      console.log('Mock: Updating job progress', { jobId, progress, status });
      return true;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
  });
};
