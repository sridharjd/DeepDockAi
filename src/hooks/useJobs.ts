
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';

export interface Job {
  id: string;
  name: string;
  type: string;
  status: string;
  progress: number;
  details: any;
  description?: string;
  job_type?: string;
  binding_affinity?: number;
  completed_at?: string;
  error_message?: string;
  result_file_url?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  protein_id?: string;
  ligand_id?: string;
  docking_settings?: any;
}

export const useJobs = () => {
  const { user } = useAuth();
  
  return useQuery<Job[]>({
    queryKey: ['jobs', user?.id],
    queryFn: () => apiClient.getJobs(),
    enabled: !!user,
  });
};

export const useCreateJob = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: (job: Partial<Job>) => {
      if (!user) throw new Error('User not authenticated');
      return apiClient.createJob(job);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      toast({
        title: "Success",
        description: "Job created successfully",
      });
    },
    onError: (error: Error) => {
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
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: ({ id, progress }: { id: string; progress: number }) => {
      return apiClient.updateJobProgress(id, progress);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to update job progress",
      });
    },
  });
};
