import React, { useState, useEffect } from 'react';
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
import { useLigands, useCreateLigand, useDeleteLigand } from '@/hooks/useLigands';
import { useToast } from '@/hooks/use-toast';
import LigandTable from './LigandTable';

const LigandWorkflow = () => {
  const { data: ligands = [], isLoading, refetch } = useLigands();
  const createLigandMutation = useCreateLigand();
  const deleteLigandMutation = useDeleteLigand();
  const { toast } = useToast();

  const [selectedLigands, setSelectedLigands] = useState<string[]>([]);
  const [newLigand, setNewLigand] = useState({
    name: '',
    input_type: 'pubchem_id',
    pubchem_id: '',
    smiles_string: '',
    file_content: ''
  });

  const handleCreateLigand = async () => {
    try {
      let ligandData: any = {
        name: newLigand.name,
      };

      if (newLigand.input_type === 'pubchem_id') {
        ligandData.pubchem_id = newLigand.pubchem_id;
      } else if (newLigand.input_type === 'smiles_string') {
        ligandData.smiles_string = newLigand.smiles_string;
      } else if (newLigand.input_type === 'file') {
        ligandData.file_content = newLigand.file_content;
      }

      await createLigandMutation.mutateAsync(ligandData);
      setNewLigand({
        name: '',
        input_type: 'pubchem_id',
        pubchem_id: '',
        smiles_string: '',
        file_content: ''
      });
      refetch();
    } catch (error) {
      console.error('Error creating ligand:', error);
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setNewLigand(prev => ({
          ...prev,
          file_content: e.target?.result as string
        }));
      };
      reader.readAsText(file);
    }
  };

  const handleDeleteLigand = async (id: string) => {
    try {
      await deleteLigandMutation.mutateAsync(id);
      setSelectedLigands(prev => prev.filter(lId => lId !== id));
      refetch();
    } catch (error) {
      console.error('Error deleting ligand:', error);
    }
  };

  const handlePrepareLigands = async () => {
    if (selectedLigands.length === 0) {
      toast({
        variant: "destructive",
        title: "No Selection",
        description: "Please select ligands to prepare",
      });
      return;
    }

    try {
      const response = await fetch('/api/ligands/process', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        },
        body: JSON.stringify({
          ligand_ids: selectedLigands,
        })
      });

      if (!response.ok) {
        throw new Error('Failed to process ligands');
      }

      const result = await response.json();
      
      toast({
        title: "Processing Started",
        description: `${selectedLigands.length} ligands queued for processing`,
      });

      setSelectedLigands([]);
      refetch();
    } catch (error) {
      console.error('Error preparing ligands:', error);
      toast({
        variant: "destructive",
        title: "Processing Failed",
        description: "Failed to start ligand processing",
      });
    }
  };

  const handleDeleteSelected = () => {
    selectedLigands.forEach(id => handleDeleteLigand(id));
  };

  const handleMoveToDocki ng = async () => {
    const readyLigands = ligands.filter(l => 
      l.preparation_status === 'completed' && 
      selectedLigands.includes(l.id)
    );

    if (readyLigands.length === 0) {
      toast({
        variant: "destructive",
        title: "No Selection",
        description: "Please select prepared ligands to move to docking",
      });
      return;
    }

    try {
      // Store selected ligands in localStorage for docking page
      localStorage.setItem('selectedLigandsForDocking', JSON.stringify(readyLigands.map(l => l.id)));
      
      toast({
        title: "Moved to Docking",
        description: `${readyLigands.length} ligands ready for docking`,
      });

      // Navigate to docking page
      window.location.href = '/services/docking';
    } catch (error) {
      console.error('Error moving to docking:', error);
      toast({
        variant: "destructive",
        title: "Failed",
        description: "Failed to move ligands to docking",
      });
    }
  };

  const toggleSelectLigand = (ligandId: string) => {
    setSelectedLigands(prev => 
      prev.includes(ligandId)
        ? prev.filter(id => id !== ligandId)
        : [...prev, ligandId]
    );
  };

  const toggleSelectAll = () => {
    const allIds = ligands.map(l => l.id);
    setSelectedLigands(prev => 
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

  // Filter ligands by status
  const pendingLigands = ligands.filter(l => !l.preparation_status || l.preparation_status === 'pending');
  const processingLigands = ligands.filter(l => l.preparation_status === 'processing');
  const readyLigands = ligands.filter(l => l.preparation_status === 'completed');

  return (
    <div className="space-y-6">
      <Tabs defaultValue="input" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="input">Input ({pendingLigands.length})</TabsTrigger>
          <TabsTrigger value="prepare">Prepare ({processingLigands.length})</TabsTrigger>
          <TabsTrigger value="ready">Ready for Docking ({readyLigands.length})</TabsTrigger>
        </TabsList>

        {/* Input Tab */}
        <TabsContent value="input">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Add New Ligand Card */}
            <Card className="border-0 bg-white/60 backdrop-blur-sm">
              <CardHeader>
                <CardTitle>Add New Ligand</CardTitle>
                <CardDescription>
                  Input ligand data from PubChem ID, file upload, or SMILES string
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="ligandName">Ligand Name</Label>
                  <Input
                    id="ligandName"
                    value={newLigand.name}
                    onChange={(e) => setNewLigand(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="Enter ligand name"
                  />
                </div>

                <div>
                  <Label htmlFor="inputType">Input Type</Label>
                  <Select 
                    value={newLigand.input_type} 
                    onValueChange={(value) => setNewLigand(prev => ({ ...prev, input_type: value }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select input type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pubchem_id">PubChem ID</SelectItem>
                      <SelectItem value="smiles_string">SMILES String</SelectItem>
                      <SelectItem value="file">Upload SDF/PDBQT</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {newLigand.input_type === 'pubchem_id' && (
                  <div>
                    <Label htmlFor="pubchemId">PubChem ID</Label>
                    <Input
                      id="pubchemId"
                      value={newLigand.pubchem_id}
                      onChange={(e) => setNewLigand(prev => ({ ...prev, pubchem_id: e.target.value }))}
                      placeholder="e.g., 2244"
                    />
                  </div>
                )}

                {newLigand.input_type === 'smiles_string' && (
                  <div>
                    <Label htmlFor="smilesString">SMILES String</Label>
                    <Input
                      id="smilesString"
                      value={newLigand.smiles_string}
                      onChange={(e) => setNewLigand(prev => ({ ...prev, smiles_string: e.target.value }))}
                      placeholder="e.g., CC(=O)Oc1ccccc1C(=O)O"
                    />
                  </div>
                )}

                {newLigand.input_type === 'file' && (
                  <div>
                    <Label htmlFor="fileUpload">Upload SDF/PDBQT File</Label>
                    <Input
                      id="fileUpload"
                      type="file"
                      accept=".sdf,.pdbqt"
                      onChange={handleFileUpload}
                    />
                  </div>
                )}

                <Button 
                  onClick={handleCreateLigand}
                  disabled={createLigandMutation.isPending || !newLigand.name}
                  className="w-full"
                >
                  <Upload className="h-4 w-4 mr-2" />
                  Add Ligand
                </Button>
              </CardContent>
            </Card>

            {/* Ligand List Card */}
            <Card className="border-0 bg-white/60 backdrop-blur-sm">
              <CardHeader>
                <CardTitle>Pending Ligands</CardTitle>
                <CardDescription>
                  Ligands ready for preparation
                </CardDescription>
              </CardHeader>
              <CardContent>
                {pendingLigands.length === 0 ? (
                  <div className="text-center py-8">
                    <Upload className="h-12 w-12 text-slate-300 mx-auto mb-4" />
                    <p className="text-slate-500">No pending ligands</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {pendingLigands.map((ligand) => (
                      <div key={ligand.id} className="flex items-center justify-between p-3 border rounded-lg">
                        <div className="flex items-center space-x-3">
                          <Checkbox
                            checked={selectedLigands.includes(ligand.id)}
                            onCheckedChange={() => toggleSelectLigand(ligand.id)}
                          />
                          <div>
                            <p className="font-medium">{ligand.name}</p>
                            <p className="text-sm text-slate-500">
                              {ligand.pubchem_id ? `PubChem: ${ligand.pubchem_id}` : 'Custom Input'}
                            </p>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteLigand(ligand.id)}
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
                  Configure ligand preparation parameters
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="pt-4 space-y-2">
                  <Button
                    onClick={handlePrepareLigands}
                    disabled={selectedLigands.length === 0}
                    className="w-full"
                  >
                    <Play className="h-4 w-4 mr-2" />
                    Prepare Selected Ligands ({selectedLigands.length})
                  </Button>
                  
                  {selectedLigands.length > 0 && (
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
                  Monitor ligand preparation progress
                </CardDescription>
              </CardHeader>
              <CardContent>
                {processingLigands.length === 0 ? (
                  <div className="text-center py-8">
                    <Settings className="h-12 w-12 text-slate-300 mx-auto mb-4" />
                    <p className="text-slate-500">No ligands being processed</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {processingLigands.map((ligand) => (
                      <div key={ligand.id} className="flex items-center justify-between p-3 border rounded-lg">
                        <div className="flex items-center space-x-3">
                          {getStatusIcon(ligand.preparation_status || 'pending')}
                          <div>
                            <p className="font-medium">{ligand.name}</p>
                            <Badge className={getStatusBadge(ligand.preparation_status || 'pending')}>
                              {ligand.preparation_status || 'Pending'}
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

        {/* Ready for Docking Tab - Updated */}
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
                    {selectedLigands.length === readyLigands.length ? 'Unselect All' : 'Select All'}
                  </Button>
                  <Button
                    onClick={handleMoveToDocki ng}
                    disabled={selectedLigands.filter(id => readyLigands.some(l => l.id === id)).length === 0}
                    className="bg-gradient-to-r from-teal-600 to-blue-600 hover:from-teal-700 hover:to-blue-700"
                  >
                    <Target className="h-4 w-4 mr-2" />
                    Move to Docking ({selectedLigands.filter(id => readyLigands.some(l => l.id === id)).length})
                  </Button>
                </div>
              </CardTitle>
              <CardDescription>
                Prepared ligands ready for molecular docking
              </CardDescription>
            </CardHeader>
            <CardContent>
              {readyLigands.length === 0 ? (
                <div className="text-center py-8">
                  <CheckCircle className="h-12 w-12 text-slate-300 mx-auto mb-4" />
                  <p className="text-slate-500">No ligands ready for docking</p>
                </div>
              ) : (
                <LigandTable
                  ligands={readyLigands}
                  isLoading={isLoading}
                  selectedLigandIds={selectedLigands}
                  onSelectionChange={setSelectedLigands}
                />
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default LigandWorkflow;
