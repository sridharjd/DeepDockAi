import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { CheckCircle, Dna, Upload, Trash2, Eye, Download, Grid3X3 } from 'lucide-react';
import { useProteins, useCreateProtein, useUpdateProtein, useDeleteProtein, Protein } from '@/hooks/useProteins';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import GridSetupModal from '@/components/GridSetupModal';
import Viewer3DModal from '@/components/Viewer3DModal';

interface ProteinPreparationWorkflowProps {
  organizationId?: string;
}

const ProteinPreparationWorkflow: React.FC<ProteinPreparationWorkflowProps> = ({ organizationId }) => {
  const [activeTab, setActiveTab] = useState('input');
  const [proteinName, setProteinName] = useState('');
  const [proteinSequence, setProteinSequence] = useState('');
  const [proteinPDBId, setProteinPDBId] = useState('');
  const [proteinDescription, setProteinDescription] = useState('');
  const [selectedProteins, setSelectedProteins] = useState<string[]>([]);
  const [selectedGridProtein, setSelectedGridProtein] = useState<Protein | null>(null);
  const [gridModalOpen, setGridModalOpen] = useState(false);
  const [selectedViewerData, setSelectedViewerData] = useState<Protein | null>(null);
  const [viewerOpen, setViewerOpen] = useState(false);
  const { user } = useAuth();
  const { toast } = useToast();

  const { data: proteins, refetch: refetchProteins } = useProteins();
  const createProteinMutation = useCreateProtein();
  const updateProteinMutation = useUpdateProtein();
  const deleteProteinMutation = useDeleteProtein();

  useEffect(() => {
    refetchProteins();
  }, [user, refetchProteins]);

  const handleCreateProtein = async () => {
    if (!proteinName || (!proteinSequence && !proteinPDBId)) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please provide a name and either a sequence or a PDB ID.",
      });
      return;
    }

    const newProtein = {
      name: proteinName,
      sequence: proteinSequence,
      pdb_id: proteinPDBId,
      description: proteinDescription,
      organization_id: organizationId,
    };

    createProteinMutation.mutate(newProtein, {
      onSuccess: () => {
        toast({
          title: "Success",
          description: "Protein created successfully.",
        });
        refetchProteins();
        setProteinName('');
        setProteinSequence('');
        setProteinPDBId('');
        setProteinDescription('');
        setActiveTab('ready');
      },
      onError: (error: any) => {
        toast({
          variant: "destructive",
          title: "Error",
          description: error.message || "Failed to create protein.",
        });
      },
    });
  };

  const handleUpdateProtein = async (proteinId: string, updatedData: Partial<Protein>) => {
    updateProteinMutation.mutate(
      { id: proteinId, data: updatedData },
      {
        onSuccess: () => {
          toast({
            title: "Success",
            description: "Protein updated successfully.",
          });
          refetchProteins();
        },
        onError: (error: any) => {
          toast({
            variant: "destructive",
            title: "Error",
            description: error.message || "Failed to update protein.",
          });
        },
      }
    );
  };

  const handleDeleteProtein = async (proteinId: string) => {
    deleteProteinMutation.mutate(proteinId, {
      onSuccess: () => {
        toast({
          title: "Success",
          description: "Protein deleted successfully.",
        });
        refetchProteins();
        setSelectedProteins(selectedProteins.filter((id) => id !== proteinId));
      },
      onError: (error: any) => {
        toast({
          variant: "destructive",
          title: "Error",
          description: error.message || "Failed to delete protein.",
        });
      },
    });
  };

  const handleSelectProtein = (proteinId: string) => {
    setSelectedProteins((prevSelected) =>
      prevSelected.includes(proteinId)
        ? prevSelected.filter((id) => id !== proteinId)
        : [...prevSelected, proteinId]
    );
  };

  const handleSelectAll = () => {
    const readyProteins = proteins ? proteins.filter((protein) => protein.preparation_status === 'completed') : [];
    if (selectedProteins.length === readyProteins.length) {
      setSelectedProteins([]);
    } else {
      setSelectedProteins(readyProteins.map((protein) => protein.id));
    }
  };

  const handleDeleteSelected = async () => {
    for (const proteinId of selectedProteins) {
      await handleDeleteProtein(proteinId);
    }
    setSelectedProteins([]);
  };

  const handleGridSave = (gridSettings: any) => {
    if (selectedGridProtein) {
      handleUpdateProtein(selectedGridProtein.id, { grid_settings: gridSettings });
    }
  };

  const readyProteins = proteins ? proteins.filter((protein) => protein.preparation_status === 'completed') : [];

  return (
    <div className="space-y-6">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList>
          <TabsTrigger value="input">
            <Dna className="h-4 w-4 mr-2" />
            Input Protein
          </TabsTrigger>
          <TabsTrigger value="ready" disabled={proteins?.length === 0}>
            <CheckCircle className="h-4 w-4 mr-2" />
            Ready for Docking
          </TabsTrigger>
        </TabsList>

        <TabsContent value="input" className="space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle>Add New Protein</CardTitle>
              <CardDescription>
                Enter protein details or upload a structure file
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="protein-name">Protein Name</Label>
                <Input
                  type="text"
                  id="protein-name"
                  placeholder="Enter protein name"
                  value={proteinName}
                  onChange={(e) => setProteinName(e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="protein-description">Description</Label>
                <Textarea
                  id="protein-description"
                  placeholder="Enter protein description"
                  value={proteinDescription}
                  onChange={(e) => setProteinDescription(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="protein-pdb-id">PDB ID (Remote)</Label>
                  <Input
                    type="text"
                    id="protein-pdb-id"
                    placeholder="Fetch from RCSB PDB"
                    value={proteinPDBId}
                    onChange={(e) => setProteinPDBId(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="protein-sequence">Sequence (Manual)</Label>
                  <Input
                    type="text"
                    id="protein-sequence"
                    placeholder="Enter protein sequence"
                    value={proteinSequence}
                    onChange={(e) => setProteinSequence(e.target.value)}
                  />
                </div>
              </div>

              <Button onClick={handleCreateProtein} disabled={createProteinMutation.isPending}>
                {createProteinMutation.isPending ? (
                  <>
                    <svg className="animate-spin h-5 w-5 mr-2" viewBox="0 0 24 24">
                      <path fill="currentColor" d="M12 4V2m0 16v2m-5.196-3.004L5.636 19.364M18.564 5.636L19.364 4.804M4 12H2m16 0h2m-3.004 5.196l.832.808M5.636 5.636l-.804.832" />
                    </svg>
                    Creating...
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4 mr-2" />
                    Add Protein
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ready" className="space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <div className="flex items-center">
                  <CheckCircle className="h-5 w-5 mr-2 text-green-600" />
                  Ready for Docking ({readyProteins.length})
                </div>
                <div className="flex items-center space-x-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleSelectAll}
                    disabled={readyProteins.length === 0}
                  >
                    {selectedProteins.length === readyProteins.length ? 'Unselect All' : 'Select All'}
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={handleDeleteSelected}
                    disabled={selectedProteins.length === 0}
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Delete Selected
                  </Button>
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="text-left py-3 px-2 w-12">
                        <input
                          type="checkbox"
                          checked={selectedProteins.length === readyProteins.length && readyProteins.length > 0}
                          onChange={handleSelectAll}
                          className="rounded"
                        />
                      </th>
                      <th className="text-left py-3 px-2 font-medium text-slate-600">Protein</th>
                      <th className="text-left py-3 px-2 font-medium text-slate-600">Source</th>
                      <th className="text-left py-3 px-2 font-medium text-slate-600">Grid</th>
                      <th className="text-left py-3 px-2 font-medium text-slate-600">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {readyProteins.map((protein) => (
                      <tr key={protein.id} className="border-b border-slate-100 hover:bg-green-50/50">
                        <td className="py-3 px-2">
                          <input
                            type="checkbox"
                            checked={selectedProteins.includes(protein.id)}
                            onChange={() => handleSelectProtein(protein.id)}
                            className="rounded"
                          />
                        </td>
                        <td className="py-3 px-2">
                          <div>
                            <p className="font-medium text-slate-800">{protein.name}</p>
                            <p className="text-sm text-slate-500">
                              {protein.pdb_id ? `PDB: ${protein.pdb_id}` : 'Custom sequence'}
                            </p>
                          </div>
                        </td>
                        <td className="py-3 px-2 text-slate-700">
                          {protein.pdb_id ? 'RCSB PDB' : 'Manual'}
                        </td>
                        <td className="py-3 px-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedGridProtein(protein);
                              setGridModalOpen(true);
                            }}
                            className="text-xs"
                          >
                            <Grid3X3 className="h-3 w-3 mr-1" />
                            {protein.grid_settings ? 'Edit Grid' : 'Setup Grid'}
                          </Button>
                        </td>
                        <td className="py-3 px-2">
                          <div className="flex space-x-1">
                            <Button 
                              size="sm" 
                              variant="ghost" 
                              className="h-8 w-8 p-0"
                              onClick={() => {
                                setSelectedViewerData(protein);
                                setViewerOpen(true);
                              }}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button size="sm" variant="ghost" className="h-8 w-8 p-0">
                              <Download className="h-4 w-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              
              {readyProteins.length === 0 && (
                <div className="text-center py-8">
                  <CheckCircle className="h-12 w-12 text-slate-300 mx-auto mb-4" />
                  <p className="text-slate-500">No proteins ready for docking yet</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Viewer3DModal
        isOpen={viewerOpen}
        onClose={() => setViewerOpen(false)}
        data={selectedViewerData}
        type="protein"
      />

      <GridSetupModal
        open={gridModalOpen}
        onOpenChange={setGridModalOpen}
        protein={selectedGridProtein!}
        onSave={handleGridSave}
      />
    </div>
  );
};

export default ProteinPreparationWorkflow;
