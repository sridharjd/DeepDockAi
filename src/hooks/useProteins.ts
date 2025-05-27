
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { db } from '@/lib/mysql';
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
      
      const connection = await db.getConnection();
      try {
        const [rows] = await connection.execute(`
          SELECT * FROM proteins 
          WHERE created_by = ? OR organization_id IN (
            SELECT organization_id FROM organization_members WHERE user_id = ?
          )
          ORDER BY created_at DESC
        `, [user.id, user.id]);
        
        return rows as Protein[];
      } finally {
        connection.release();
      }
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
      
      const connection = await db.getConnection();
      try {
        const proteinId = crypto.randomUUID();
        await connection.execute(`
          INSERT INTO proteins (
            id, name, pdb_id, description, structure_file_path, structure_file_url,
            preparation_status, preparation_settings, molecular_weight, chain_count,
            residue_count, created_by, organization_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          proteinId,
          protein.name,
          protein.pdb_id,
          protein.description,
          protein.structure_file_path,
          protein.structure_file_url,
          protein.preparation_status,
          JSON.stringify(protein.preparation_settings),
          protein.molecular_weight,
          protein.chain_count,
          protein.residue_count,
          user.id,
          protein.organization_id
        ]);
        
        const [rows] = await connection.execute(
          'SELECT * FROM proteins WHERE id = ?',
          [proteinId]
        );
        
        return (rows as any[])[0] as Protein;
      } finally {
        connection.release();
      }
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
      const connection = await db.getConnection();
      try {
        const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
        const values = Object.values(updates);
        
        await connection.execute(
          `UPDATE proteins SET ${setClause} WHERE id = ?`,
          [...values, id]
        );
        
        const [rows] = await connection.execute(
          'SELECT * FROM proteins WHERE id = ?',
          [id]
        );
        
        return (rows as any[])[0] as Protein;
      } finally {
        connection.release();
      }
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
      const connection = await db.getConnection();
      try {
        await connection.execute('DELETE FROM proteins WHERE id = ?', [id]);
      } finally {
        connection.release();
      }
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
