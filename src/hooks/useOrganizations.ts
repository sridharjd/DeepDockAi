
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { mockDb } from '@/lib/mockDatabase';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';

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
      
      // Mock implementation - return empty array for now
      console.log('Mock: Fetching organizations for user', user.id);
      return [];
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
      
      // Mock implementation
      console.log('Mock: Creating organization', org);
      
      const newOrg = {
        id: crypto.randomUUID(),
        ...org,
        created_by: user.id,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      
      return newOrg;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-organizations'] });
      toast({
        title: "Success",
        description: "Organization created successfully (mock)",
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
