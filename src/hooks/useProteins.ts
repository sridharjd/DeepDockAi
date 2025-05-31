
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';

export interface Protein {
  id: string;
  name: string;
  pdb_id?: string;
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
  resolution?: number;
  method?: string;
  chains?: string;
  residues?: number;
  selected_chains?: string[];
  binding_sites?: any;
  grid_settings?: {
    auto_grid: boolean;
    center_x?: number;
    center_y?: number;
    center_z?: number;
    size_x?: number;
    size_y?: number;
    size_z?: number;
  };
  selected?: boolean;
  created_by: string;
  organization_id?: string;
  created_at: string;
  updated_at: string;
}     

export const useProteins = () => {
  const { user } = useAuth();
  
  return useQuery<Protein[]>({
    queryKey: ['proteins', user?.id],
    queryFn: () => apiClient.getProteins(),
    enabled: !!user,
    refetchInterval: 5000,
  });
};

export const useCreateProtein = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: (protein: any) => {
      if (!user) throw new Error('User not authenticated');
      return apiClient.createProtein(protein);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['proteins'] });
      toast({
        title: "Success",
        description: "Protein(s) created successfully",
      });
    },
    onError: (error) => {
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
    mutationFn: (id: string) => {
      return apiClient.deleteProtein(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['proteins'] });
      toast({
        title: "Success",
        description: "Protein deleted successfully",
      });
    },
    onError: (error: Error) => {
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
    mutationFn: ({ id, data }: { id: string; data: Partial<Protein> }) => {
      return apiClient.updateProtein(id, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['proteins'] });
      toast({
        title: "Success",
        description: "Protein updated successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to update protein",
      });
    },
  });
};
