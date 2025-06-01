import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Upload, Download, Play, Trash2, Settings, Eye, CheckCircle, AlertCircle, Clock, Target } from 'lucide-react';
import { useProteins, useCreateProtein, useUpdateProtein, useDeleteProtein } from '@/hooks/useProteins';
import { useToast } from '@/hooks/use-toast';
import GridSetupModal from './GridSetupModal';
import Viewer3DModal from './Viewer3DModal';

interface ProteinPreparationWorkflowProps {
  organizationId?: string;
}

const ProteinPreparationWorkflow: React.FC<ProteinPreparationWorkflowProps> = ({ organizationId }) => {
  const { data: proteins = [], isLoading, refetch } = useProteins();
  const createProteinMutation = useCreateProtein();
  const updateProteinMutation = useUpdateProtein();
  const deleteProteinMutation = useDeleteProtein();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [selectedProteins, setSelectedProteins] = useState<string[]>([]);
  const [newProtein, setNewProtein] = useState({
    name: '',
    input_type: 'pdb_id',
    pdb_id: '',
    sequence: '',
    file_content: ''
  });

  const [preparationSettings, setPreparationSettings] = useState({
    ph: 7.4,
    add_hydrogens: true,
    remove_heterogens: false,
    remove_water: true,
    optimize_loops: false
  });

  const [gridModalOpen, setGridModalOpen] = useState(false);
  const [viewerModalOpen, setViewerModalOpen] = useState(false);
  const [selectedProteinForGrid, setSelectedProteinForGrid] = useState<any>(null);
  const [selectedProteinForViewer, setSelectedProteinForViewer] = useState<any>(null);

  const handleCreateProtein = async () => {
    try {
      let proteinData: any = {
        name: newProtein.name,
        organization_id: organizationId
      };

      if (newProtein.input_type === 'pdb_id') {
        proteinData.pdb_id = newProtein.pdb_id;
      } else if (newProtein.input_type === 'sequence') {
        proteinData.sequence = newProtein.sequence;
      } else if (newProtein.input_type === 'file') {
        proteinData.file_content = newProtein.file_content;
      }

      await createProteinMutation.mutateAsync(proteinData);
      setNewProtein({
        name: '',
        input_type: 'pdb_id',
        pdb_id: '',
        sequence: '',
        file_content: ''
      });
      refetch();
    } catch (error) {
      console.error('Error creating protein:', error);
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setNewProtein(prev => ({
          ...prev,
          file_content: e.target?.result as string
        }));
      };
      reader.readAsText(file);
    }
  };

  const handleUpdateProtein = async (id: string, updates: any) => {
    try {
      // Ensure we have valid fields to update
      const validUpdates = Object.entries(updates).reduce((acc, [key, value]) => {
        if (value !== undefined && value !== null) {
          acc[key] = value;
        }
        return acc;
      }, {} as Record<string, any>);

      if (Object.keys(validUpdates).length === 0) {
        throw new Error('No valid fields to update');
      }

      await updateProteinMutation.mutateAsync({ 
        id, 
        data: validUpdates 
      });
      refetch();
    } catch (error) {
      console.error('Error updating protein:', error);
      toast({
        variant: "destructive",
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to update protein",
      });
    }
  };

  const handleDeleteProtein = async (id: string) => {
    try {
      await deleteProteinMutation.mutateAsync(id);
      setSelectedProteins(prev => prev.filter(pId => pId !== id));
      refetch();
    } catch (error) {
      console.error('Error deleting protein:', error);
    }
  };

  const handlePrepareProteins = async () => {
    if (selectedProteins.length === 0) {
      toast({
        variant: "destructive",
        title: "No Selection",
        description: "Please select proteins to prepare",
      });
      return;
    }

    try {
      const response = await fetch('/api/protein-processing/process', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        },
        body: JSON.stringify({
          protein_ids: selectedProteins,
          preparation_settings: preparationSettings
        })
      });

      if (!response.ok) {
        throw new Error('Failed to process proteins');
      }

      const result = await response.json();
      
      toast({
        title: "Processing Started",
        description: `${result.summary.total} proteins queued for processing`,
      });

      setSelectedProteins([]);
      refetch();
    } catch (error) {
      console.error('Error preparing proteins:', error);
      toast({
        variant: "destructive",
        title: "Processing Failed",
        description: "Failed to start protein processing",
      });
    }
  };

  const handleDeleteSelected = () => {
    selectedProteins.forEach(id => handleDeleteProtein(id));
  };

  const handleGridSetup = (protein: any) => {
    setSelectedProteinForGrid(protein);
    setGridModalOpen(true);
  };

  const handleGridSave = async (gridSettings: any) => {
    if (selectedProteinForGrid) {
      await handleUpdateProtein(selectedProteinForGrid.id, {
        grid_settings: JSON.stringify(gridSettings)
      });
    }
    setGridModalOpen(false);
    setSelectedProteinForGrid(null);
  };

  const handleView3D = (protein: any) => {
    setSelectedProteinForViewer(protein);
    setViewerModalOpen(true);
  };

  const handleMoveToDocking = async () => {
    const readyProteins = proteins.filter(p => 
      p.preparation_status === 'completed' && 
      selectedProteins.includes(p.id)
    );

    if (readyProteins.length === 0) {
      toast({
        variant: "destructive",
        title: "No Selection",
        description: "Please select prepared proteins to move to docking",
      });
      return;
    }

    try {
      // Store selected proteins in localStorage for docking page
      localStorage.setItem('selectedProteinsForDocking', JSON.stringify(readyProteins.map(p => p.id)));
      
      toast({
        title: "Moved to Docking",
        description: `${readyProteins.length} proteins ready for docking`,
      });

      // Navigate to docking page
      navigate('/services/docking');
    } catch (error) {
      console.error('Error moving to docking:', error);
      toast({
        variant: "destructive",
        title: "Failed",
        description: "Failed to move proteins to docking",
      });
    }
  };

  // Add this function to check if a protein is ready for docking
  const isProteinReadyForDocking = (protein: any) => {
    return protein.preparation_status === 'completed';
  };

  // Add this function to get the count of selected ready proteins
  const getSelectedReadyProteinsCount = () => {
    return selectedProteins.filter(id => {
      const protein = proteins.find(p => p.id === id);
      return protein && isProteinReadyForDocking(protein);
    }).length;
  };

  const toggleSelectProtein = (proteinId: string) => {
    setSelectedProteins(prev => 
      prev.includes(proteinId)
        ? prev.filter(id => id !== proteinId)
        : [...prev, proteinId]
    );
  };

  const toggleSelectAll = () => {
    const allIds = proteins.map(p => p.id);
    setSelectedProteins(prev => 
      prev.length === allIds.length ? [] : allIds
    );
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="h-4 w-4 text-green-600" />;
      case 'processing':
        return <Clock className="h-4 w-4 text-yellow-600" />;
      case 'failed':
        return <AlertCircle className="h-4 w-4 text-red-600" />;
      default:
        return <Clock className="h-4 w-4 text-gray-600" />;
    }
  };

  const getStatusBadge = (status: string) => {
    const variants = {
      'completed': 'bg-green-100 text-green-700',
      'processing': 'bg-yellow-100 text-yellow-700',
      'failed': 'bg-red-100 text-red-700',
      'pending': 'bg-gray-100 text-gray-700'
    };
    return variants[status as keyof typeof variants] || variants.pending;
  };

  // Filter proteins by status
  const pendingProteins = proteins.filter(p => !p.preparation_status || p.preparation_status === 'pending');
  const processingProteins = proteins.filter(p => p.preparation_status === 'processing');
  const readyProteins = proteins.filter(p => p.preparation_status === 'completed');

  return (
    <div className="space-y-6">
      <Tabs defaultValue="input" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="input">Input ({pendingProteins.length})</TabsTrigger>
          <TabsTrigger value="prepare">Prepare ({processingProteins.length})</TabsTrigger>
          <TabsTrigger value="ready">Ready for Docking ({readyProteins.length})</TabsTrigger>
        </TabsList>

        {/* Input Tab */}
        <TabsContent value="input">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Add New Protein Card */}
            <Card className="border-0 bg-white/60 backdrop-blur-sm">
              <CardHeader>
                <CardTitle>Add New Protein</CardTitle>
                <CardDescription>
                  Input protein data from PDB ID, file upload, or FASTA sequence
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="proteinName">Protein Name</Label>
                  <Input
                    id="proteinName"
                    value={newProtein.name}
                    onChange={(e) => setNewProtein(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="Enter protein name"
                  />
                </div>

                <div>
                  <Label htmlFor="inputType">Input Type</Label>
                  <Select 
                    value={newProtein.input_type} 
                    onValueChange={(value) => setNewProtein(prev => ({ ...prev, input_type: value }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select input type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pdb_id">PDB ID</SelectItem>
                      <SelectItem value="file">Upload PDB/PDBQT</SelectItem>
                      <SelectItem value="sequence">FASTA Sequence</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {newProtein.input_type === 'pdb_id' && (
                  <div>
                    <Label htmlFor="pdbId">PDB ID</Label>
                    <Input
                      id="pdbId"
                      value={newProtein.pdb_id}
                      onChange={(e) => setNewProtein(prev => ({ ...prev, pdb_id: e.target.value }))}
                      placeholder="e.g., 1ABC"
                    />
                  </div>
                )}

                {newProtein.input_type === 'file' && (
                  <div>
                    <Label htmlFor="fileUpload">Upload PDB/PDBQT File</Label>
                    <Input
                      id="fileUpload"
                      type="file"
                      accept=".pdb,.pdbqt"
                      onChange={handleFileUpload}
                    />
                  </div>
                )}

                {newProtein.input_type === 'sequence' && (
                  <div>
                    <Label htmlFor="sequence">FASTA Sequence</Label>
                    <Textarea
                      id="sequence"
                      value={newProtein.sequence}
                      onChange={(e) => setNewProtein(prev => ({ ...prev, sequence: e.target.value }))}
                      placeholder=">Protein Name&#10;MKLLKIAAGFSVFVALFVLVSSAAV..."
                      rows={6}
                    />
                  </div>
                )}

                <Button 
                  onClick={handleCreateProtein}
                  disabled={createProteinMutation.isPending || !newProtein.name}
                  className="w-full"
                >
                  <Upload className="h-4 w-4 mr-2" />
                  Add Protein
                </Button>
              </CardContent>
            </Card>

            {/* Protein List Card */}
            <Card className="border-0 bg-white/60 backdrop-blur-sm">
              <CardHeader>
                <CardTitle>Pending Proteins</CardTitle>
                <CardDescription>
                  Proteins ready for preparation
                </CardDescription>
              </CardHeader>
              <CardContent>
                {pendingProteins.length === 0 ? (
                  <div className="text-center py-8">
                    <Upload className="h-12 w-12 text-slate-300 mx-auto mb-4" />
                    <p className="text-slate-500">No pending proteins</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {pendingProteins.map((protein) => (
                      <div key={protein.id} className="flex items-center justify-between p-3 border rounded-lg">
                        <div className="flex items-center space-x-3">
                          <Checkbox
                            checked={selectedProteins.includes(protein.id)}
                            onCheckedChange={() => toggleSelectProtein(protein.id)}
                          />
                          <div>
                            <p className="font-medium">{protein.name}</p>
                            <p className="text-sm text-slate-500">
                              {protein.pdb_id ? `PDB: ${protein.pdb_id}` : 'Custom Input'}
                            </p>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteProtein(protein.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Prepare Tab */}
        <TabsContent value="prepare">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Preparation Settings Card */}
            <Card className="border-0 bg-white/60 backdrop-blur-sm">
              <CardHeader>
                <CardTitle>Preparation Settings</CardTitle>
                <CardDescription>
                  Configure protein preparation parameters
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="ph">pH Value</Label>
                  <Input
                    id="ph"
                    type="number"
                    value={preparationSettings.ph}
                    onChange={(e) => setPreparationSettings(prev => ({ 
                      ...prev, 
                      ph: parseFloat(e.target.value) || 7.4 
                    }))}
                    step="0.1"
                    min="1"
                    max="14"
                  />
                </div>

                <div className="space-y-3">
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="addHydrogens"
                      checked={preparationSettings.add_hydrogens}
                      onCheckedChange={(checked) => setPreparationSettings(prev => ({ 
                        ...prev, 
                        add_hydrogens: checked as boolean 
                      }))}
                    />
                    <Label htmlFor="addHydrogens">Add Hydrogens</Label>
                  </div>

                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="removeHeterogens"
                      checked={preparationSettings.remove_heterogens}
                      onCheckedChange={(checked) => setPreparationSettings(prev => ({ 
                        ...prev, 
                        remove_heterogens: checked as boolean 
                      }))}
                    />
                    <Label htmlFor="removeHeterogens">Remove Heterogens</Label>
                  </div>

                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="removeWater"
                      checked={preparationSettings.remove_water}
                      onCheckedChange={(checked) => setPreparationSettings(prev => ({ 
                        ...prev, 
                        remove_water: checked as boolean 
                      }))}
                    />
                    <Label htmlFor="removeWater">Remove Water</Label>
                  </div>

                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="optimizeLoops"
                      checked={preparationSettings.optimize_loops}
                      onCheckedChange={(checked) => setPreparationSettings(prev => ({ 
                        ...prev, 
                        optimize_loops: checked as boolean 
                      }))}
                    />
                    <Label htmlFor="optimizeLoops">Optimize Loops</Label>
                  </div>
                </div>

                <div className="pt-4 space-y-2">
                  <Button
                    onClick={handlePrepareProteins}
                    disabled={selectedProteins.length === 0}
                    className="w-full"
                  >
                    <Play className="h-4 w-4 mr-2" />
                    Prepare Selected Proteins ({selectedProteins.length})
                  </Button>
                  
                  {selectedProteins.length > 0 && (
                    <Button
                      variant="outline"
                      onClick={handleDeleteSelected}
                      className="w-full"
                    >
                      <Trash2 className="h-4 w-4 mr-2" />
                      Delete Selected
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Processing Status Card */}
            <Card className="border-0 bg-white/60 backdrop-blur-sm">
              <CardHeader>
                <CardTitle>Processing Status</CardTitle>
                <CardDescription>
                  Monitor protein preparation progress
                </CardDescription>
              </CardHeader>
              <CardContent>
                {processingProteins.length === 0 ? (
                  <div className="text-center py-8">
                    <Settings className="h-12 w-12 text-slate-300 mx-auto mb-4" />
                    <p className="text-slate-500">No proteins being processed</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {processingProteins.map((protein) => (
                      <div key={protein.id} className="flex items-center justify-between p-3 border rounded-lg">
                        <div className="flex items-center space-x-3">
                          {getStatusIcon(protein.preparation_status || 'pending')}
                          <div>
                            <p className="font-medium">{protein.name}</p>
                            <Badge className={getStatusBadge(protein.preparation_status || 'pending')}>
                              {protein.preparation_status || 'Pending'}
                            </Badge>
                          </div>
                        </div>
                        <div className="text-sm text-slate-500">
                          Processing...
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Ready for Docking Tab */}
        <TabsContent value="ready">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>Ready for Docking</span>
                <div className="flex space-x-2">
                  <Button
                    variant="outline"
                    onClick={toggleSelectAll}
                    size="sm"
                  >
                    {selectedProteins.length === readyProteins.length ? 'Unselect All' : 'Select All'}
                  </Button>
                  <Button
                    onClick={handleMoveToDocking}
                    disabled={selectedProteins.filter(id => readyProteins.some(p => p.id === id)).length === 0}
                    className="bg-gradient-to-r from-teal-600 to-blue-600 hover:from-teal-700 hover:to-blue-700"
                  >
                    <Target className="h-4 w-4 mr-2" />
                    Move to Docking ({selectedProteins.filter(id => readyProteins.some(p => p.id === id)).length})
                  </Button>
                </div>
              </CardTitle>
              <CardDescription>
                Prepared proteins ready for molecular docking
              </CardDescription>
            </CardHeader>
            <CardContent>
              {readyProteins.length === 0 ? (
                <div className="text-center py-8">
                  <CheckCircle className="h-12 w-12 text-slate-300 mx-auto mb-4" />
                  <p className="text-slate-500">No proteins ready for docking</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {readyProteins.map((protein) => (
                    <div key={protein.id} className="flex items-center justify-between p-3 border rounded-lg">
                      <div className="flex items-center space-x-3">
                        <Checkbox
                          checked={selectedProteins.includes(protein.id)}
                          onCheckedChange={() => toggleSelectProtein(protein.id)}
                        />
                        <div className="flex items-center space-x-2">
                          {getStatusIcon('completed')}
                          <div>
                            <p className="font-medium">{protein.name}</p>
                            <p className="text-sm text-slate-500">
                              {protein.pdb_id ? `PDB: ${protein.pdb_id}` : 'Custom Input'}
                            </p>
                          </div>
                        </div>
                      </div>
                      <div className="flex space-x-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleGridSetup(protein)}
                        >
                          <Settings className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleView3D(protein)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteProtein(protein.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Grid Setup Modal */}
      <GridSetupModal
        open={gridModalOpen}
        onOpenChange={setGridModalOpen}
        protein={selectedProteinForGrid}
        onSave={handleGridSave}
      />

      {/* 3D Viewer Modal */}
      <Viewer3DModal
        isOpen={viewerModalOpen}
        onClose={() => setViewerModalOpen(false)}
        data={selectedProteinForViewer}
        type="protein"
      />
    </div>
  );
};

export default ProteinPreparationWorkflow;
