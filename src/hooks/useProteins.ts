import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';

export interface Protein {
  id: string;
  name: string;
  pdb_id?: string;
  description?: string;
  file_path?: string;
  file_url?: string;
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