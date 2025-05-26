
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';

export interface Ligand {
  id: string;
  name: string;
  pubchem_id?: string;
  smiles_string?: string;
  structure_file_path?: string;
  structure_file_url?: string;
  molecular_weight?: number;
  logp?: number;
  hbd?: number;
  hba?: number;
  rotatable_bonds?: number;
  lipinski_compliant: boolean;
  preparation_status: 'pending' | 'processing' | 'completed' | 'failed';
  preparation_settings: any;
  created_by: string;
  organization_id?: string;
  created_at: string;
  updated_at: string;
}

export const useLigands = () => {
  const { user } = useAuth();
  
  return useQuery({
    queryKey: ['ligands', user?.id],
    queryFn: async () => {
      if (!user) throw new Error('User not authenticated');
      
      const { data, error } = await supabase
        .from('ligands')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return data as Ligand[];
    },
    enabled: !!user,
  });
};

export const useCreateLigand = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async (ligand: Omit<Ligand, 'id' | 'created_by' | 'created_at' | 'updated_at'>) => {
      if (!user) throw new Error('User not authenticated');
      
      const { data, error } = await supabase
        .from('ligands')
        .insert({
          ...ligand,
          created_by: user.id,
        })
        .select()
        .single();
      
      if (error) throw error;
      return data as Ligand;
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
