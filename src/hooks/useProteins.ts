
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';

export interface Protein {
  id: string;
  name: string;
  pdb_id?: string;
  description?: string;
  structure_file_path?: string;
  structure_file_url?: string;
  preparation_status: 'pending' | 'processing' | 'completed' | 'failed';
  preparation_settings: any;
  molecular_weight?: number;
  chain_count?: number;
  residue_count?: number;
  created_by: string;
  organization_id?: string;
  created_at: string;
  updated_at: string;
}

export const useProteins = () => {
  const { user } = useAuth();
  
  return useQuery({
    queryKey: ['proteins', user?.id],
    queryFn: () => apiClient.getProteins(),
    enabled: !!user,
  });
};

export const useCreateProtein = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: (protein: Omit<Protein, 'id' | 'created_by' | 'created_at' | 'updated_at'>) => {
      if (!user) throw new Error('User not authenticated');
      return apiClient.createProtein(protein);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['proteins'] });
      toast({
        title: "Success",
        description: "Protein created successfully",
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to create protein",
      });
    },
  });
};

export const useUpdateProtein = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: ({ id, updates }: { id: string; updates: Partial<Protein> }) => {
      return apiClient.updateProtein(id, updates);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['proteins'] });
      toast({
        title: "Success",
        description: "Protein updated successfully",
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to update protein",
      });
    },
  });
};

export const useDeleteProtein = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: (id: string) => apiClient.deleteProtein(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['proteins'] });
      toast({
        title: "Success",
        description: "Protein deleted successfully",
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to delete protein",
      });
    },
  });
};
