// useLigands.ts
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';

export interface Ligand {
  id: string;
  name: string;
  pubchem_id?: string;
  smiles_string?: string;
  prepared_smiles?: string;
  molecular_formula?: string;
  molecular_weight?: number;
  logp?: number;
  hbd?: number;
  hba?: number;
  rotatable_bonds?: number;
  tpsa?: number;
  lipinski_compliant?: boolean;
  description?: string;
  preparation_status: 'pending' | 'processing' | 'completed' | 'failed';
  preparation_settings: any;
  selected?: boolean;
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
    refetchInterval: false,
    staleTime: 5 * 60 * 1000,
  });
};

export const useCreateLigand = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  
  return useMutation({
    // Accept 'id' as optional for deduplication
    mutationFn: (ligand: Omit<Ligand, 'created_by' | 'created_at' | 'updated_at'>) => {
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
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to create ligand",
      });
    },
  });
};

export const useUpdateLigand = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Ligand> }) => {
      return apiClient.updateLigand(id, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ligands'] });
      toast({
        title: "Success",
        description: "Ligand updated successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to update ligand",
      });
    },
  });
};

export const useDeleteLigand = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: (params: { id: string; cascade?: boolean }) => {
      return apiClient.deleteLigand(params.id, params.cascade || false);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ligands'] });
      toast({
        title: "Success",
        description: "Ligand deleted successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to delete ligand",
      });
    },
  });
};

export const useFetchFromPubChem = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation<Ligand, Error, { cid: string; name?: string }>({
    mutationFn: ({ cid, name }) => {
      return apiClient.fetchLigandFromPubChemPost({ cid, name });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ligands'] });
      toast({
        title: "Success",
        description: "Ligand fetched from PubChem successfully",
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to fetch ligand from PubChem",
      });
    },
  });
};

export const useProcessLigands = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation<{ results: any[]; errors: any[] }, Error, { ligand_ids: string[]; preparation_settings: any }>({
    mutationFn: ({ ligand_ids, preparation_settings }) => {
      return apiClient.processLigands({ ligand_ids, preparation_settings });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ligands'] });
      toast({
        title: "Success",
        description: "Ligands processed successfully",
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to process ligands",
      });
    },
  });
};
