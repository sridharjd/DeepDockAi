import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { useEffect } from 'react';
import io from 'socket.io-client';

const socket = io(import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000');

export interface DockingResult {
  id: string;
  name: string;
  job_name?: string;
  protein_count?: number;
  ligand_count?: number;
  description?: string;
  job_type: 'docking';
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  docking_settings?: any;
  error_message?: string;
  created_by: string;
  completed_at?: string;
  created_at: string;
  updated_at: string;
  total_combinations?: number;
  completed_combinations?: number;
  failed_combinations?: number;
  combinations?: DockingCombination[];
}

export interface DockingCombination {
  id: string;
  job_id: string;
  protein_id: string;
  ligand_id: string;
  protein_name: string;
  ligand_name: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress: number;
  binding_affinity?: number;
  error_message?: string;
  created_at: string;
  updated_at: string;
  poses?: DockingPose[];
  pocket_id?: string;
}

export interface DockingPose {
  rank: number;
  binding_affinity: number;
  rmsd?: number;
  rmsd_lower?: number;
  rmsd_upper?: number;
  ligand_efficiency?: number;
  interactions?: string[];
  pose_file_path?: string;
}

export const useDockingResults = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    socket.on('connect', () => {
      console.log('[useDockingResults] Socket connected');
    });

    socket.on('disconnect', () => {
      console.log('[useDockingResults] Socket disconnected');
    });

    socket.on('connect_error', (err) => {
      console.error('[useDockingResults] Socket connection error:', err);
    });

    socket.on('docking_completed', ({ jobId }) => {
      console.log(`[useDockingResults] Docking job ${jobId} completed. Invalidating cache.`);
      queryClient.invalidateQueries({ queryKey: ['docking-results'] });
      console.log('[useDockingResults] Cache invalidated. Next refetch will get updated data.');
    });

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('connect_error');
      socket.off('docking_completed');
    };
  }, [queryClient]);
  
  return useQuery<DockingResult[]>({
    queryKey: ['docking-results', user?.id],
    queryFn: async () => {
      console.log('[useDockingResults] Fetching docking results...');
      const jobs = await apiClient.getDockingResults();
      console.log('[useDockingResults] Fetched raw jobs:', jobs);
      
      // For each job, fetch its combinations and poses
      const jobsWithDetails = await Promise.all(jobs.map(async (job: DockingResult) => {
        if (job.job_type === 'docking') {
          const detailedJob = await apiClient.getDockingResult(job.id);
          console.log(`[useDockingResults] Fetched detailed job ${job.id}:`, detailedJob);
          return detailedJob;
        }
        return job;
      }));

      console.log('[useDockingResults] Returning jobs with details:', jobsWithDetails);
      return jobsWithDetails;
    },
    enabled: !!user,
    refetchInterval: 5000, // Poll every 5 seconds for running jobs
  });
};

export const useRunDocking = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: ({ protein_ids, ligand_ids, docking_settings, job_name }: { 
      protein_ids: string[]; 
      ligand_ids: string[]; 
      docking_settings: any;
      job_name?: string;
    }) => {
      if (!user) throw new Error('User not authenticated');
      return apiClient.runDocking({ protein_ids, ligand_ids, docking_settings, job_name });
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['docking-results'] });
      toast({
        title: "Docking Started",
        description: `${data.summary.total_combinations} docking jobs initiated`,
      });
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "Docking Failed",
        description: error.message || "Failed to start docking",
      });
    },
  });
};

export const useCancelDocking = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: (jobId: string) => {
      return apiClient.cancelDockingJob(jobId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['docking-results'] });
      toast({
        title: "Docking Cancelled",
        description: "The docking job has been cancelled successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "Cancellation Failed",
        description: error.message || "Failed to cancel docking job",
      });
    },
  });
};

export const useDeleteDockingJob = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (jobId: string) => apiClient.deleteDockingJob(jobId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['docking-results'] });
      toast({ title: "Job Deleted", description: "The docking job was deleted." });
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "Delete Failed",
        description: error.message || "Failed to delete docking job",
      });
    },
  });
};

export const useCombinedPDBDownload = () => {
  // Returns a function to fetch the combined PDB for a given combinationId
  return async (combinationId: string) => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';
    const url = `${backendUrl}/docking/combined-pdb/${combinationId}`;
    const response = await fetch(url, {
      method: 'GET',
      credentials: 'include',
    });
    if (!response.ok) {
      throw new Error(`Failed to fetch combined PDB: ${response.statusText}`);
    }
    // Return the blob for download or visualization
    return await response.blob();
  };
};
