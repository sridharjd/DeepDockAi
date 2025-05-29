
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
  molecular_formula?: string;
  molecular_weight?: number;
  logp?: number;
  hbd?: number;
  hba?: number;
  rotatable_bonds?: number;
  tpsa?: number;
  lipinski_compliant?: boolean;
  description?: string;
  structure_file_path?: string;
  structure_file_url?: string;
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
    refetchInterval: false,
    staleTime: 5 * 60 * 1000,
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
    mutationFn: (id: string) => {
      return apiClient.deleteLigand(id);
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
      return apiClient.request('/ligands/fetch-pubchem', {
        method: 'POST',
        body: JSON.stringify({ cid, name }),
      });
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
  
  return useMutation({
    mutationFn: ({ ligand_ids, filters, preparation_settings }: { 
      ligand_ids: string[]; 
      filters?: any;
      preparation_settings?: any;
    }) => {
      return apiClient.request('/ligands/process', {
        method: 'POST',
        body: JSON.stringify({ ligand_ids, filters, preparation_settings }),
      });
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['ligands'] });
      toast({
        title: "Success",
        description: `Processing started for ${data.results.length} ligands`,
      });
      if (data.errors.length > 0) {
        data.errors.forEach((error: any) => {
          toast({
            variant: "destructive",
            title: "Processing Error",
            description: `Failed to process ligand ${error.ligand_id}: ${error.error}`,
          });
        });
      }
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to process ligands",
      });
    },
  });
};

export const useCalculateMolecularProperties = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: (ligandIds: string[]) => {
      return apiClient.request('/ligands/calculate-properties', {
        method: 'POST',
        body: JSON.stringify({ ligand_ids: ligandIds }),
      });
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['ligands'] });
      toast({
        title: "Success",
        description: `Properties calculated for ${data.results.length} ligands`,
      });
      if (data.errors.length > 0) {
        data.errors.forEach((error: any) => {
          toast({
            variant: "destructive",
            title: "Calculation Error",
            description: `Failed for ligand ${error.ligand_id}: ${error.error}`,
          });
        });
      }
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to calculate molecular properties",
      });
    },
  });
};
