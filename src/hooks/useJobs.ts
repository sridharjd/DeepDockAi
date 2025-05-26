
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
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
      
      const { data, error } = await supabase
        .from('jobs')
        .select(`
          *,
          proteins:protein_id(name),
          ligands:ligand_id(name)
        `)
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return data as Job[];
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
      
      const { data, error } = await supabase
        .from('jobs')
        .insert({
          ...job,
          created_by: user.id,
          status: 'queued',
          progress: 0,
        })
        .select()
        .single();
      
      if (error) throw error;
      return data as Job;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      toast({
        title: "Success",
        description: "Job created successfully",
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
      const { data, error } = await supabase.rpc('update_job_progress', {
        job_uuid: jobId,
        new_progress: progress,
        new_status: status
      });
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
  });
};
