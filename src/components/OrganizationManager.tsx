
import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Plus, Users, Settings } from 'lucide-react';
import { useUserOrganizations, useCreateOrganization } from '@/hooks/useOrganizations';

const OrganizationManager = () => {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
  });

  const { data: organizations, isLoading } = useUserOrganizations();
  const createOrganization = useCreateOrganization();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      await createOrganization.mutateAsync({
        name: formData.name,
        description: formData.description,
        settings: {},
      });
      
      setFormData({ name: '', description: '' });
      setShowCreateForm(false);
    } catch (error) {
      console.error('Error creating organization:', error);
    }
  };

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case 'owner': return 'bg-purple-100 text-purple-800';
      case 'admin': return 'bg-blue-100 text-blue-800';
      case 'member': return 'bg-green-100 text-green-800';
      case 'viewer': return 'bg-gray-100 text-gray-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          Loading organizations...
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center">
            <Users className="h-5 w-5 mr-2" />
            My Organizations
          </CardTitle>
          <Button onClick={() => setShowCreateForm(!showCreateForm)} size="sm">
            <Plus className="h-4 w-4 mr-2" />
            Create Organization
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {showCreateForm && (
            <Card className="border-dashed">
              <CardContent className="pt-6">
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <Label htmlFor="org-name">Organization Name</Label>
                    <Input
                      id="org-name"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="Enter organization name"
                      required
                    />
                  </div>
                  
                  <div>
                    <Label htmlFor="org-description">Description</Label>
                    <Textarea
                      id="org-description"
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      placeholder="Enter organization description"
                    />
                  </div>
                  
                  <div className="flex gap-2">
                    <Button type="submit" disabled={createOrganization.isPending}>
                      Create
                    </Button>
                    <Button type="button" variant="outline" onClick={() => setShowCreateForm(false)}>
                      Cancel
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {organizations?.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              You're not a member of any organizations yet. Create one to get started with team collaboration.
            </div>
          ) : (
            <div className="space-y-3">
              {organizations?.map((org) => (
                <div key={org.organization_id} className="border rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold">{org.organization_name}</h3>
                      <p className="text-sm text-gray-500">
                        Joined {new Date(org.joined_at).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge className={getRoleBadgeColor(org.user_role)}>
                        {org.user_role.toUpperCase()}
                      </Badge>
                      <Button variant="outline" size="sm">
                        <Settings className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default OrganizationManager;
