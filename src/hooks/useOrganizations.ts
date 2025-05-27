
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { db } from '@/lib/mysql';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { RowDataPacket } from 'mysql2';

export interface Organization {
  id: string;
  name: string;
  description?: string;
  settings: any;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export interface OrganizationMember {
  id: string;
  organization_id: string;
  user_id: string;
  role: 'owner' | 'admin' | 'member' | 'viewer';
  joined_at: string;
}

export const useUserOrganizations = () => {
  const { user } = useAuth();
  
  return useQuery({
    queryKey: ['user-organizations', user?.id],
    queryFn: async () => {
      if (!user) throw new Error('User not authenticated');
      
      const connection = await db.getConnection();
      try {
        const [rows] = await connection.execute<RowDataPacket[]>(`
          SELECT o.id as organization_id, o.name as organization_name, om.role as user_role, om.joined_at
          FROM organizations o
          JOIN organization_members om ON o.id = om.organization_id
          WHERE om.user_id = ?
          ORDER BY om.joined_at DESC
        `, [user.id]);
        
        return rows;
      } finally {
        connection.release();
      }
    },
    enabled: !!user,
  });
};

export const useCreateOrganization = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async (org: Omit<Organization, 'id' | 'created_by' | 'created_at' | 'updated_at'>) => {
      if (!user) throw new Error('User not authenticated');
      
      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        
        const orgId = crypto.randomUUID();
        
        // Create organization
        await connection.execute(`
          INSERT INTO organizations (id, name, description, settings, created_by)
          VALUES (?, ?, ?, ?, ?)
        `, [orgId, org.name, org.description, JSON.stringify(org.settings), user.id]);
        
        // Add creator as owner
        await connection.execute(`
          INSERT INTO organization_members (id, organization_id, user_id, role)
          VALUES (?, ?, ?, ?)
        `, [crypto.randomUUID(), orgId, user.id, 'owner']);
        
        await connection.commit();
        
        const [rows] = await connection.execute<RowDataPacket[]>(
          'SELECT * FROM organizations WHERE id = ?',
          [orgId]
        );
        
        return rows[0] as Organization;
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-organizations'] });
      toast({
        title: "Success",
        description: "Organization created successfully",
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to create organization",
      });
    },
  });
};
