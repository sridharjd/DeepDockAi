
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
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
    queryFn: async () => {
      if (!user) throw new Error('User not authenticated');
      
      const { data, error } = await supabase
        .from('proteins')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return data as Protein[];
    },
    enabled: !!user,
  });
};

export const useCreateProtein = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async (protein: Omit<Protein, 'id' | 'created_by' | 'created_at' | 'updated_at'>) => {
      if (!user) throw new Error('User not authenticated');
      
      const { data, error } = await supabase
        .from('proteins')
        .insert({
          ...protein,
          created_by: user.id,
        })
        .select()
        .single();
      
      if (error) throw error;
      return data as Protein;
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
    mutationFn: async ({ id, updates }: { id: string; updates: Partial<Protein> }) => {
      const { data, error } = await supabase
        .from('proteins')
        .update(updates)
        .eq('id', id)
        .select()
        .single();
      
      if (error) throw error;
      return data as Protein;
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
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('proteins')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    },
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
