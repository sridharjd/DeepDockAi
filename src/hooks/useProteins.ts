import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';

export interface Protein {
  id: string;
  name: string;
  pdb_id?: string;
  uniprot_id?: string;
  description?: string;
  sequence?: string;
  prepared_sequence?: string;
  preparation_status: 'pending' | 'processing' | 'completed' | 'failed';
  preparation_status_details?: {
    remove_water?: 'completed' | 'skipped';
    add_hydrogens?: 'completed' | 'skipped';
    assign_charges?: 'completed' | 'skipped';
    remove_heteroatoms?: 'completed' | 'skipped';
    optimize_side_chains?: 'completed' | 'skipped';
  };
  preparationSettings: {
    remove_water: boolean;
    add_hydrogens: boolean;
    assign_charges: boolean;
    remove_heteroatoms: boolean;
    optimize_side_chains: boolean;
    ph: number;
    output_format: 'pdbqt' | 'pdb' | 'mol2';
  };
  prepared_pdb_path?: string;
  prepared_pdbqt_path?: string;
  p2rank_output_path?: string;
  p2rank_status?: string;
  p2rank_error_message?: string;
  p2rank_completed_at?: string;
  p2rank_settings?: any;
  p2rank_pocket_count?: number;
  p2rank_mean_score?: number;
  resolution?: number;
  method?: string;
  chains?: string;
  residues?: number;
  selected_chains?: string[];
  pockets?: {
    id: string;
    rank: number;
    score: number;
    center: {
      x: number;
      y: number;
      z: number;
    };
    size: {
      x: number;
      y: number;
      z: number;
    };
    residues: string[];
    surface_points: number;
  }[];
  selected?: boolean;
  structure_source?: 'alphafold' | 'rcsb' | 'unknown';
  created_by: string;
  organization_id?: string;
  created_at: string;
  updated_at: string;
  pocket_id?: string;
  pocket_ids?: string[];
}     

export const useProteins = () => {
  const { user } = useAuth();
  
  return useQuery<Protein[]>({
    queryKey: ['proteins', user?.id],
    queryFn: async () => {
      console.log('[useProteins] Fetching proteins for user:', user?.id);
      const proteins = await apiClient.getProteins();
      console.log('[useProteins] Fetched proteins:', proteins);
      return proteins;
    },
    enabled: !!user,
    refetchInterval: 5000,
  });
};

export const useCreateProtein = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async (protein: any) => {
      console.log('[useCreateProtein] Creating protein:', protein);
      if (!user) throw new Error('User not authenticated');
      const result = await apiClient.createProtein(protein);
      console.log('[useCreateProtein] Protein created:', result);
      return result;
    },
    onSuccess: (data) => {
      console.log('[useCreateProtein] Success:', data);
      queryClient.invalidateQueries({ queryKey: ['proteins'] });
      toast({
        title: "Success",
        description: "Protein(s) created successfully",
      });
    },
    onError: (error) => {
      console.error('[useCreateProtein] Error:', error);
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to create protein(s)",
      });
    },
  });
};

export const useDeleteProtein = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async (id: string) => {
      console.log('[useDeleteProtein] Deleting protein:', id);
      const result = await apiClient.deleteProtein(id);
      console.log('[useDeleteProtein] Protein deleted:', result);
      return result;
    },
    onSuccess: (data) => {
      console.log('[useDeleteProtein] Success:', data);
      queryClient.invalidateQueries({ queryKey: ['proteins'] });
      toast({
        title: "Success",
        description: "Protein deleted successfully",
      });
    },
    onError: (error: Error) => {
      console.error('[useDeleteProtein] Error:', error);
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to delete protein",
      });
    },
  });
};

export const useUpdateProtein = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<Protein> }) => {
      console.log('[useUpdateProtein] Updating protein:', { id, data });
      const result = await apiClient.updateProtein(id, data);
      console.log('[useUpdateProtein] Protein updated:', result);
      return result;
    },
    onSuccess: (data) => {
      console.log('[useUpdateProtein] Success:', data);
      queryClient.invalidateQueries({ queryKey: ['proteins'] });
      toast({
        title: "Success",
        description: "Protein updated successfully",
      });
    },
    onError: (error: Error) => {
      console.error('[useUpdateProtein] Error:', error);
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to update protein",
      });
    },
  });
};
