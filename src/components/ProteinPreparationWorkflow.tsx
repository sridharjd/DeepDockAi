import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { AlertCircle, Loader2, Plus, Play, Database, Eye, Download, Trash2, Grid3X3, CheckSquare, Square } from 'lucide-react';
import { useProteins, useCreateProtein, useDeleteProtein, useUpdateProtein } from '@/hooks/useProteins';
import { useToast } from '@/hooks/use-toast';
import Viewer3DModal from '@/components/Viewer3DModal';
import GridSetupModal from '@/components/GridSetupModal';

interface ProteinPreparationWorkflowProps {
  organizationId?: string;
}

const ProteinPreparationWorkflow: React.FC<ProteinPreparationWorkflowProps> = ({ organizationId }) => {
  const [activeTab, setActiveTab] = useState('input');
  const [pdbId, setPdbId] = useState('');
  const [proteinName, setProteinName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedAll, setSelectedAll] = useState(false);
  const [viewer3DModal, setViewer3DModal] = useState<{ open: boolean; protein?: any }>({ open: false });
  const [gridModal, setGridModal] = useState<{ open: boolean; protein?: any }>({ open: false });

  const [preparationSettings, setPreparationSettings] = useState({
    remove_water: true,
    add_hydrogens: true,
    assign_charges: true,
    remove_heteroatoms: false,
    optimize_side_chains: true,
    ph: 7.4,
    output_format: 'pdbqt' as 'pdbqt' | 'pdb' | 'mol2'
  });

  const { data: proteins = [], refetch } = useProteins();
  const createProtein = useCreateProtein();
  const deleteProtein = useDeleteProtein();
  const updateProtein = useUpdateProtein();
  const { toast } = useToast();

  // Fix CORS by using a backend proxy
  const handlePdbFetch = async () => {
    if (!pdbId.trim()) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please enter a PDB ID",
      });
      return;
    }

    setIsLoading(true);
    try {
      // Use backend API to fetch FASTA sequence (avoiding CORS)
      const response = await fetch(`http://localhost:5000/api/proteins/fetch-fasta/${pdbId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch protein data: ${response.statusText}`);
      }

      const data = await response.json();
      
      await createProtein.mutateAsync({
        name: proteinName || `Protein ${pdbId.toUpperCase()}`,
        pdb_id: pdbId.toUpperCase(),
        sequence: data.sequence,
        preparation_status: 'pending',
        preparationSettings,
        organization_id: organizationId,
      });

      setPdbId('');
      setProteinName('');
      toast({
        title: "Success",
        description: "Protein sequence fetched and added successfully",
      });
    } catch (error) {
      console.error('PDB fetch error:', error);
      toast({
        variant: "destructive",
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to fetch protein data",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectAll = () => {
    const newSelectedAll = !selectedAll;
    setSelectedAll(newSelectedAll);
    
    proteins.forEach(protein => {
      if (protein.preparation_status === 'completed') {
        updateProtein.mutate({
          id: protein.id,
          data: { selected: newSelectedAll }
        });
      }
    });
  };

  const handleSelectProtein = (proteinId: string, selected: boolean) => {
    updateProtein.mutate({
      id: proteinId,
      data: { selected }
    });
  };

  const handleDeleteSelected = async () => {
    const selectedProteins = proteins.filter(p => p.selected && p.preparation_status === 'completed');
    
    if (selectedProteins.length === 0) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "No proteins selected for deletion",
      });
      return;
    }

    try {
      await Promise.all(selectedProteins.map(protein => 
        deleteProtein.mutateAsync(protein.id)
      ));
      setSelectedAll(false);
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to delete some proteins",
      });
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-green-100 text-green-700';
      case 'processing': return 'bg-yellow-100 text-yellow-700';
      case 'failed': return 'bg-red-100 text-red-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const readyProteins = proteins.filter(p => p.preparation_status === 'completed');

  return (
    <div className="space-y-6">
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="input">Protein Input</TabsTrigger>
          <TabsTrigger value="ready">Ready for Docking</TabsTrigger>
        </TabsList>

        <TabsContent value="input" className="space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center">
                <Database className="h-5 w-5 mr-2 text-teal-600" />
                PDB ID Input
              </CardTitle>
              <CardDescription>
                Enter PDB ID to fetch protein sequence from RCSB database
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="pdb-id">PDB ID</Label>
                  <Input
                    id="pdb-id"
                    value={pdbId}
                    onChange={(e) => setPdbId(e.target.value.toUpperCase())}
                    placeholder="e.g., 1HTM, 3CL7"
                    maxLength={4}
                  />
                </div>
                <div>
                  <Label htmlFor="protein-name">Protein Name (Optional)</Label>
                  <Input
                    id="protein-name"
                    value={proteinName}
                    onChange={(e) => setProteinName(e.target.value)}
                    placeholder="Custom protein name"
                  />
                </div>
              </div>
              
              <Button 
                onClick={handlePdbFetch} 
                disabled={isLoading || !pdbId.trim()}
                className="w-full"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Fetching Protein...
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4 mr-2" />
                    Fetch Protein from PDB
                  </>
                )}
              </Button>
            </CardContent>
          </Card>

          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle>Preparation Settings</CardTitle>
              <CardDescription>
                Configure protein preparation steps
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center space-x-2">
                <Switch
                  id="remove-water"
                  checked={preparationSettings.remove_water}
                  onCheckedChange={(checked) =>
                    setPreparationSettings({ ...preparationSettings, remove_water: checked })
                  }
                />
                <Label htmlFor="remove-water">Remove Water Molecules</Label>
              </div>
              
              <div className="flex items-center space-x-2">
                <Switch
                  id="add-hydrogens"
                  checked={preparationSettings.add_hydrogens}
                  onCheckedChange={(checked) =>
                    setPreparationSettings({ ...preparationSettings, add_hydrogens: checked })
                  }
                />
                <Label htmlFor="add-hydrogens">Add Hydrogens</Label>
              </div>
              
              <div className="flex items-center space-x-2">
                <Switch
                  id="assign-charges"
                  checked={preparationSettings.assign_charges}
                  onCheckedChange={(checked) =>
                    setPreparationSettings({ ...preparationSettings, assign_charges: checked })
                  }
                />
                <Label htmlFor="assign-charges">Assign Charges</Label>
              </div>
              
              <div className="flex items-center space-x-2">
                <Switch
                  id="remove-heteroatoms"
                  checked={preparationSettings.remove_heteroatoms}
                  onCheckedChange={(checked) =>
                    setPreparationSettings({ ...preparationSettings, remove_heteroatoms: checked })
                  }
                />
                <Label htmlFor="remove-heteroatoms">Remove Heteroatoms</Label>
              </div>
              
              <div className="flex items-center space-x-2">
                <Switch
                  id="optimize-side-chains"
                  checked={preparationSettings.optimize_side_chains}
                  onCheckedChange={(checked) =>
                    setPreparationSettings({ ...preparationSettings, optimize_side_chains: checked })
                  }
                />
                <Label htmlFor="optimize-side-chains">Optimize Side Chains</Label>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="ph">pH</Label>
                  <Input
                    id="ph"
                    type="number"
                    step="0.1"
                    value={preparationSettings.ph}
                    onChange={(e) =>
                      setPreparationSettings({ ...preparationSettings, ph: parseFloat(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <Label htmlFor="output-format">Output Format</Label>
                  <Select value={preparationSettings.output_format} onValueChange={(value) => setPreparationSettings({ ...preparationSettings, output_format: value as any })}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select format" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pdbqt">PDBQT</SelectItem>
                      <SelectItem value="pdb">PDB</SelectItem>
                      <SelectItem value="mol2">MOL2</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle>Process Protein</CardTitle>
              <CardDescription>
                Start the protein preparation workflow
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <AlertCircle className="h-4 w-4 text-yellow-500 inline-block mr-1" />
                <span className="text-sm text-yellow-700">
                  Processing may take a few minutes depending on the protein size and settings.
                </span>
              </div>
              <Button
                disabled={isLoading}
                className="w-full mt-4"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 mr-2" />
                    Start Processing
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
                <span className="flex items-center">
                  <CheckSquare className="h-5 w-5 mr-2 text-green-600" />
                  Ready for Docking ({readyProteins.length})
                </span>
                <div className="flex items-center space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSelectAll}
                  >
                    {selectedAll ? (
                      <>
                        <Square className="h-4 w-4 mr-2" />
                        Unselect All
                      </>
                    ) : (
                      <>
                        <CheckSquare className="h-4 w-4 mr-2" />
                        Select All
                      </>
                    )}
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={handleDeleteSelected}
                    disabled={!proteins.some(p => p.selected)}
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Delete Selected
                  </Button>
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {readyProteins.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  No proteins ready for docking yet. Process some proteins first.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-slate-200">
                        <th className="text-left py-3 px-2 font-medium text-slate-600">Select</th>
                        <th className="text-left py-3 px-2 font-medium text-slate-600">Protein</th>
                        <th className="text-left py-3 px-2 font-medium text-slate-600">Sequence Length</th>
                        <th className="text-left py-3 px-2 font-medium text-slate-600">Grid Setup</th>
                        <th className="text-left py-3 px-2 font-medium text-slate-600">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {readyProteins.map((protein) => (
                        <tr key={protein.id} className="border-b border-slate-100 hover:bg-teal-50/50">
                          <td className="py-3 px-2">
                            <Checkbox
                              checked={protein.selected || false}
                              onCheckedChange={(checked) => 
                                handleSelectProtein(protein.id, checked as boolean)
                              }
                            />
                          </td>
                          <td className="py-3 px-2">
                            <div>
                              <p className="font-medium text-slate-800">{protein.name}</p>
                              <p className="text-sm text-slate-500">PDB: {protein.pdb_id}</p>
                            </div>
                          </td>
                          <td className="py-3 px-2 text-slate-700">
                            {protein.sequence ? `${protein.sequence.length} AA` : 'N/A'}
                          </td>
                          <td className="py-3 px-2">
                            {protein.grid_settings ? (
                              <Badge className="bg-green-100 text-green-700">
                                {protein.grid_settings.auto_grid ? 'Auto' : 'Manual'}
                              </Badge>
                            ) : (
                              <Badge className="bg-gray-100 text-gray-700">Not Set</Badge>
                            )}
                          </td>
                          <td className="py-3 px-2">
                            <div className="flex space-x-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 w-8 p-0"
                                onClick={() => setViewer3DModal({ open: true, protein })}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 w-8 p-0"
                              >
                                <Download className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 w-8 p-0"
                                onClick={() => setGridModal({ open: true, protein })}
                              >
                                <Grid3X3 className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 w-8 p-0 text-red-600 hover:text-red-700"
                                onClick={() => deleteProtein.mutate(protein.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Viewer3DModal
        open={viewer3DModal.open}
        onOpenChange={(open) => setViewer3DModal({ open })}
        data={viewer3DModal.protein}
        type="protein"
      />

      <GridSetupModal
        open={gridModal.open}
        onOpenChange={(open) => setGridModal({ open })}
        protein={gridModal.protein}
        onSave={(gridSettings) => {
          if (gridModal.protein) {
            updateProtein.mutate({
              id: gridModal.protein.id,
              data: { grid_settings: gridSettings }
            });
          }
        }}
      />
    </div>
  );
};

export default ProteinPreparationWorkflow;
