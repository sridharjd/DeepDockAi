
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { db } from '@/lib/mysql';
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
      
      const connection = await db.getConnection();
      try {
        const [rows] = await connection.execute(`
          SELECT * FROM ligands 
          WHERE created_by = ? OR organization_id IN (
            SELECT organization_id FROM organization_members WHERE user_id = ?
          )
          ORDER BY created_at DESC
        `, [user.id, user.id]);
        
        return rows as Ligand[];
      } finally {
        connection.release();
      }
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
      
      const connection = await db.getConnection();
      try {
        const ligandId = crypto.randomUUID();
        await connection.execute(`
          INSERT INTO ligands (
            id, name, pubchem_id, smiles_string, structure_file_path, structure_file_url,
            molecular_weight, logp, hbd, hba, rotatable_bonds, lipinski_compliant,
            preparation_status, preparation_settings, created_by, organization_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          ligandId,
          ligand.name,
          ligand.pubchem_id,
          ligand.smiles_string,
          ligand.structure_file_path,
          ligand.structure_file_url,
          ligand.molecular_weight,
          ligand.logp,
          ligand.hbd,
          ligand.hba,
          ligand.rotatable_bonds,
          ligand.lipinski_compliant,
          ligand.preparation_status,
          JSON.stringify(ligand.preparation_settings),
          user.id,
          ligand.organization_id
        ]);
        
        const [rows] = await connection.execute(
          'SELECT * FROM ligands WHERE id = ?',
          [ligandId]
        );
        
        return (rows as any[])[0] as Ligand;
      } finally {
        connection.release();
      }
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
