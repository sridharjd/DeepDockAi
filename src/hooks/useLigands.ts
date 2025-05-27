
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';

export interface Ligand {
  id: string;
  name: string;
  smiles?: string;
  inchi?: string;
  molecular_formula?: string;
  molecular_weight?: number;
  description?: string;
  file_path?: string;
  file_url?: string;
  preparation_status: 'pending' | 'processing' | 'completed' | 'failed';
  preparation_settings: any;
  created_by: string;
  organization_id?: string;
  created_at: string;
  updated_at: string;
}

export const useLigands = () => {
  const { user } = useAuth();
  
  return useQuery<Ligand[]>({
    queryKey: ['ligands', user?.id],
    queryFn: () => apiClient.getLigands(),
    enabled: !!user,
  });
};

export const useCreateLigand = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: (ligand: Omit<Ligand, 'id' | 'created_by' | 'created_at' | 'updated_at'>) => {
      if (!user) throw new Error('User not authenticated');
      return apiClient.createLigand(ligand);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ligands'] });
      toast({
        title: "Success",
        description: "Ligand created successfully",
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to create ligand",
      });
    },
  });
};
