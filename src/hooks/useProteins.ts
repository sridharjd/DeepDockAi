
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
  preparation_settings: any;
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
