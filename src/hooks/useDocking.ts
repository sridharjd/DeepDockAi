import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';

export interface DockingResult {
  id: string;
  protein_id: string;
  ligand_id: string;
  protein_name: string;
  ligand_name: string;
  status: 'running' | 'completed' | 'failed';
  progress: number;
  binding_affinity?: number;
  output_pdbqt?: string;
  pose_data?: any[];
  docking_settings?: any;
  error_message?: string;
  created_by: string;
  completed_at?: string;
  created_at: string;
  updated_at: string;
}

export const useDockingResults = () => {
  const { user } = useAuth();
  
  return useQuery<DockingResult[]>({
    queryKey: ['docking-results', user?.id],
    queryFn: () => apiClient.getDockingResults(),
    enabled: !!user,
    refetchInterval: 5000, // Poll every 5 seconds for running jobs
  });
};

export const useRunDocking = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: ({ protein_ids, ligand_ids, docking_settings }: { 
      protein_ids: string[]; 
      ligand_ids: string[]; 
      docking_settings: any 
    }) => {
      if (!user) throw new Error('User not authenticated');
      return apiClient.runDocking({ protein_ids, ligand_ids, docking_settings });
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
