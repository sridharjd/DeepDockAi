import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Upload, Search, Filter, Eye, Download, Loader2, Dna, Atom, Trash2 } from 'lucide-react';
import { useProteins, useCreateProtein } from '@/hooks/useProteins';
import { useToast } from '@/hooks/use-toast';
import ProteinVisualization from './ProteinVisualization';
import ProteinFilters from './ProteinFilters';
import { useAuth } from '@/contexts/AuthContext';
import { apiClient } from '@/lib/api';

// Define response types for API calls
interface ProteinResponse {
  results: Array<{ id: string; pdb_id: string; message: string }>;
  errors: Array<{ name: string; error: string }>;
}

interface PrepareResponse {
  results: Array<{ protein_id: string; message: string }>;
  errors: Array<{ protein_id: string; error: string }>;
}

const socket = io('http://localhost:5000', { withCredentials: true });

interface Protein {
  id: string;
  name: string;
  pdb_id?: string;
  preparation_status: string;
  preparation_status_details?: {
    remove_water?: 'completed' | 'skipped';
    add_hydrogens?: 'completed' | 'skipped';
    assign_charges?: 'completed' | 'skipped';
    remove_heteroatoms?: 'completed' | 'skipped';
    optimize_side_chains?: 'completed' | 'skipped';
  };
  resolution?: number;
  method?: string;
  chains?: string;
  residues?: number;
  selected_chains?: string[];
}

const ProteinPreparationWorkflow = () => {
  const [pdbIds, setPdbIds] = useState('');
  const [fetching, setFetching] = useState(false);
  const [selectedProteins, setSelectedProteins] = useState<string[]>([]);
  const [fileContentForView, setFileContentForView] = useState<string | null>(null);
  const [chainSelections, setChainSelections] = useState<{ [key: string]: string[] }>({});
  const [preparationSettings, setPreparationSettings] = useState({
    remove_water: true,
    add_hydrogens: false,
    assign_charges: true,
    remove_heteroatoms: false,
    optimize_side_chains: true,
    ph: 7.4,
    output_format: 'pdbqt',
  });

  const { data: proteins, isLoading, refetch } = useProteins();
  const createProtein = useCreateProtein();
  const { toast } = useToast();
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;

    socket.on('connect', () => {
      console.log('Connected to Socket.IO server');
      socket.emit('join', user.id);
    });

    socket.on('connect_error', (err) => {
      console.error('Socket.IO connection error:', err.message);
      toast({
        title: 'Connection Error',
        description: 'Failed to connect to server',
        variant: 'destructive',
      });
    });

    socket.on('preparation-update', ({ proteinId, status, outputFile, error }) => {
      toast({
        title: status === 'completed' ? 'Preparation Complete' : status === 'processing' ? 'Preparation Started' : 'Preparation Failed',
        description: status === 'completed' ? `Protein ${proteinId} is ready` : status === 'processing' ? `Processing protein ${proteinId}` : error || 'Unknown error',
        variant: status === 'completed' ? 'default' : status === 'processing' ? 'default' : 'destructive',
      });
      if (status === 'completed' || status === 'failed') {
        refetch();
      }
    });

    return () => {
      socket.off('connect');
      socket.off('connect_error');
      socket.off('preparation-update');
      socket.emit('leave', user.id);
    };
  }, [user, refetch, toast]);

  const handleFetchFromPDB = async () => {
    if (!pdbIds.trim()) return;

    setFetching(true);
    const pdbIdArray = pdbIds.split(',').map(id => id.trim().toUpperCase()).filter(id => id);
    const payload = {
      proteins: pdbIdArray.map(pdbId => ({
        name: `PDB Structure ${pdbId}`,
        pdb_id: pdbId,
        description: `Fetched from RCSB PDB: ${pdbId}`,
        preparation_settings: preparationSettings,
        selected_chains: chainSelections[pdbId] || [],
      })),
    };
    console.log('Sending payload to backend:', payload);
    try {
      const response = await createProtein.mutateAsync(payload) as ProteinResponse;
      setPdbIds('');
      toast({
        title: 'Success',
        description: `Fetched ${response.results.length} proteins successfully`,
        variant: response.errors.length > 0 ? 'default' : 'default',
      });
      if (response.errors.length > 0) {
        response.errors.forEach((err) => {
          toast({
            title: 'Error',
            description: `Failed to fetch PDB ${err.name}: ${err.error}`,
            variant: 'destructive',
          });
        });
      }
    } catch (error) {
      console.error('Error fetching from PDB:', error);
      toast({
        title: 'Error',
        description: 'Failed to fetch proteins from PDB',
        variant: 'destructive',
      });
    } finally {
      setFetching(false);
    }
  };

  const handlePrepareProteins = async () => {
    if (selectedProteins.length === 0) {
      toast({
        title: 'Error',
        description: 'No proteins selected for preparation',
        variant: 'destructive',
      });
      return;
    }

    try {
      const payload = { protein_ids: selectedProteins, preparation_settings: preparationSettings };
      console.log('Sending prepare payload to backend:', payload);
      const response = await apiClient.request<PrepareResponse>(`/proteins/prepare`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      response.results.forEach((result) => {
        toast({
          title: 'Success',
          description: result.message,
          variant: 'default',
        });
      });
      response.errors.forEach((err) => {
        toast({
          title: 'Error',
          description: `Failed to prepare protein ${err.protein_id}: ${err.error}`,
          variant: 'destructive',
        });
      });
    } catch (error: any) {
      console.error('Error preparing proteins:', error.message);
      toast({
        title: 'Error',
        description: error.message || 'Failed to initiate protein preparation',
        variant: 'destructive',
      });
    }
  };

  const handleDeleteProtein = async (proteinId: string) => {
    try {
      await apiClient.deleteProtein(proteinId);
      setSelectedProteins(prev => prev.filter(id => id !== proteinId));
      toast({
        title: 'Success',
        description: 'Protein deleted successfully',
        variant: 'default',
      });
      refetch();
    } catch (error: any) {
      console.error('Error deleting protein:', error.message);
      toast({
        title: 'Error',
        description: 'Failed to delete protein',
        variant: 'destructive',
      });
    }
  };

  const handleDownload = async (protein: Protein) => {
    try {
      const response = await apiClient.request<Blob>(`/proteins/${protein.id}/download`, {
        method: 'GET',
        responseType: 'blob',
      });

      const url = window.URL.createObjectURL(response);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${protein.name.replace(/\s+/g, '_')}.pdbqt`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast({
        title: 'Success',
        description: `Downloaded ${protein.name}`,
        variant: 'default',
      });
    } catch (error: any) {
      console.error('Error downloading protein:', error.message);
      toast({
        title: 'Error',
        description: 'Failed to download protein',
        variant: 'destructive',
      });
    }
  };

  const handleView = async (protein: Protein) => {
    try {
      const response = await apiClient.request<Blob>(`/proteins/${protein.id}/download`, {
        method: 'GET',
        responseType: 'blob',
      });

      const text = await response.text();
      setSelectedProteins([protein.id]);
      setFileContentForView(text);
      toast({
        title: 'Success',
        description: `Loaded ${protein.name} for viewing`,
        variant: 'default',
      });
    } catch (error: any) {
      console.error('Error fetching protein for viewing:', error.message);
      toast({
        title: 'Error',
        description: 'Failed to load protein for viewing',
        variant: 'destructive',
      });
    }
  };

  const handleChainSelection = (proteinId: string, chain: string, checked: boolean) => {
    setChainSelections(prev => ({
      ...prev,
      [proteinId]: checked
        ? [...(prev[proteinId] || []), chain]
        : (prev[proteinId] || []).filter(c => c !== chain),
    }));
  };

  const readyForDockingProteins = proteins?.filter(p => p.preparation_status === 'completed') || [];
  const processingProteins = proteins?.filter(p => p.preparation_status === 'processing') || [];

  return (
    <div className="space-y-6">
      <Tabs defaultValue="fetch" className="space-y-6">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="fetch">Fetch/Upload</TabsTrigger>
          <TabsTrigger value="filter">Filter & Select</TabsTrigger>
          <TabsTrigger value="prepare">Prepare</TabsTrigger>
          <TabsTrigger value="visualize">Visualize</TabsTrigger>
        </TabsList>

        <TabsContent value="fetch" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Search className="h-5 w-5 mr-2 text-blue-600" />
                  Fetch from PDB
                </CardTitle>
                <CardDescription>
                  Download protein structures from RCSB Protein Data Bank (comma-separated PDB IDs)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="pdb-input">PDB IDs</Label>
                  <div className="flex space-x-2">
                    <Input 
                      id="pdb-input" 
                      placeholder="e.g., 1HSG, 3CL0, 6LU7"
                      value={pdbIds}
                      onChange={(e) => setPdbIds(e.target.value)}
                      className="flex-1"
                    />
                    <Button 
                      onClick={handleFetchFromPDB}
                      disabled={fetching || !pdbIds.trim()}
                    >
                      {fetching ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Search className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>
                <div className="text-sm text-gray-600">
                  Popular targets: 1HSG (HIV protease), 3CL0 (SARS-CoV), 6LU7 (COVID-19)
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Upload className="h-5 w-5 mr-2 text-green-600" />
                  Upload Structure
                </CardTitle>
                <CardDescription>
                  Upload your own protein structure files
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center">
                  <Upload className="h-8 w-8 mx-auto mb-2 text-gray-400" />
                  <p className="text-sm text-gray-600 mb-2">
                    Drop files here or click to browse
                  </p>
                  <p className="text-xs text-gray-500">
                    Supports: PDB, PDBQT, MOL2, CIF
                  </p>
                  <input 
                    type="file" 
                    accept=".pdb,.pdbqt,.mol2,.cif"
                    className="hidden"
                    multiple
                  />
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="filter" className="space-y-6">
          <ProteinFilters />
          
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <Filter className="h-5 w-5 mr-2 text-purple-600" />
                Available Proteins
              </CardTitle>
              <CardDescription>
                Select proteins for preparation and docking
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="text-center py-8">
                  <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4" />
                  <p>Loading proteins...</p>
                </div>
              ) : proteins && proteins.length > 0 ? (
                <div className="space-y-2">
                  {proteins.map((protein) => (
                    <div key={protein.id} className="flex items-center justify-between p-3 border rounded-lg hover:bg-gray-50">
                      <div className="flex items-center space-x-3">
                        <Checkbox 
                          checked={selectedProteins.includes(protein.id)}
                          onCheckedChange={(checked) => {
                            setSelectedProteins(prev => 
                              checked ? [...prev, protein.id] : prev.filter(id => id !== protein.id)
                            );
                          }}
                        />
                        <div>
                          <span className="font-medium">{protein.name}</span>
                          {protein.pdb_id && (
                            <Badge variant="outline" className="ml-2">{protein.pdb_id}</Badge>
                          )}
                          <div className="text-sm text-gray-600">
                            {protein.resolution != null && `Resolution: ${protein.resolution} Å | `}
                            {protein.method && `Method: ${protein.method} | `}
                            {protein.residues && `Residues: ${protein.residues}`}
                          </div>
                          {protein.chains && (
                            <div className="text-sm">
                              Chains: {protein.chains.split(', ').map(chain => (
                                <label key={`${protein.id}-${chain}`} className="inline-flex items-center ml-2">
                                  <Checkbox
                                    id={`${protein.id}-${chain}`}
                                    checked={chainSelections[protein.id]?.includes(chain)}
                                    onCheckedChange={(checked) => handleChainSelection(protein.id, chain, checked as boolean)}
                                  />
                                  <span className="ml-1">{chain}</span>
                                </label>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex space-x-2">
                        <Badge className={
                          protein.preparation_status === 'completed' ? 'bg-green-100 text-green-800' :
                          protein.preparation_status === 'processing' ? 'bg-blue-100 text-blue-800' :
                          protein.preparation_status === 'failed' ? 'bg-red-100 text-red-800' :
                          'bg-yellow-100 text-yellow-800'
                        }>
                          {protein.preparation_status}
                        </Badge>
                        <Button size="sm" variant="destructive" onClick={() => handleDeleteProtein(protein.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <Dna className="h-16 w-16 text-gray-300 mx-auto mb-4" />
                  <p className="text-gray-500 mb-4">No proteins available</p>
                  <p className="text-sm text-gray-400">Fetch or upload proteins to get started</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="prepare" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Atom className="h-5 w-5 mr-2 text-orange-600" />
                  Preparation Settings
                </CardTitle>
                <CardDescription>
                  Configure protein preparation parameters
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-4">
                  <div className="flex items-center space-x-2">
                    <Checkbox 
                      id="remove-water"
                      checked={preparationSettings.remove_water}
                      onCheckedChange={(checked) => 
                        setPreparationSettings(prev => ({ ...prev, remove_water: checked as boolean }))
                      }
                    />
                    <Label htmlFor="remove-water">Remove water molecules</Label>
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    <Checkbox 
                      id="add-hydrogens"
                      checked={preparationSettings.add_hydrogens}
                      onCheckedChange={(checked) => 
                        setPreparationSettings(prev => ({ ...prev, add_hydrogens: checked as boolean }))
                      }
                    />
                    <Label htmlFor="add-hydrogens">Add hydrogen atoms</Label>
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    <Checkbox 
                      id="assign-charges"
                      checked={preparationSettings.assign_charges}
                      onCheckedChange={(checked) => 
                        setPreparationSettings(prev => ({ ...prev, assign_charges: checked as boolean }))
                      }
                    />
                    <Label htmlFor="assign-charges">Assign partial charges</Label>
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    <Checkbox 
                      id="remove-heteroatoms"
                      checked={preparationSettings.remove_heteroatoms}
                      onCheckedChange={(checked) => 
                        setPreparationSettings(prev => ({ ...prev, remove_heteroatoms: checked as boolean }))
                      }
                    />
                    <Label htmlFor="remove-heteroatoms">Remove heteroatoms</Label>
                  </div>

                  <div className="flex items-center space-x-2">
                    <Checkbox 
                      id="optimize-side-chains"
                      checked={preparationSettings.optimize_side_chains}
                      onCheckedChange={(checked) => 
                        setPreparationSettings(prev => ({ ...prev, optimize_side_chains: checked as boolean }))
                      }
                    />
                    <Label htmlFor="optimize-side-chains">Optimize side chains</Label>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="ph">pH Value</Label>
                    <Input 
                      id="ph"
                      type="number"
                      step="0.1"
                      min="1"
                      max="14"
                      value={preparationSettings.ph}
                      onChange={(e) => 
                        setPreparationSettings(prev => ({ ...prev, ph: parseFloat(e.target.value) }))
                      }
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="output-format">Output Format</Label>
                    <Select 
                      value={preparationSettings.output_format}
                      onValueChange={(value) => 
                        setPreparationSettings(prev => ({ ...prev, output_format: value }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pdbqt">PDBQT (AutoDock)</SelectItem>
                        <SelectItem value="pdb">PDB</SelectItem>
                        <SelectItem value="mol2">MOL2</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <Button 
                  className="w-full"
                  onClick={handlePrepareProteins}
                  disabled={selectedProteins.length === 0 || selectedProteins.some(id => 
                    proteins?.find(p => p.id === id)?.preparation_status === 'processing' ||
                    proteins?.find(p => p.id === id)?.preparation_status === 'completed'
                  )}
                >
                  Prepare Selected Proteins
                </Button>
              </CardContent>
            </Card>

            <div className="space-y-6">
              {processingProteins.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle>Processing Proteins</CardTitle>
                    <CardDescription>Currently preparing proteins...</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {processingProteins.map((protein) => (
                        <div key={protein.id} className="flex items-center space-x-3">
                          <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
                          <span>{protein.name} ({protein.pdb_id})</span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}

              <Card>
                <CardHeader>
                  <CardTitle>Ready for Docking</CardTitle>
                  <CardDescription>
                    Proteins prepared and ready for molecular docking
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {readyForDockingProteins.length > 0 ? (
                    <div className="space-y-2">
                      {readyForDockingProteins.map((protein) => (
                        <div key={protein.id} className="flex items-center justify-between p-3 border rounded-lg bg-green-50">
                          <div>
                            <span className="font-medium">{protein.name}</span>
                            {protein.pdb_id && (
                              <Badge variant="outline" className="ml-2">{protein.pdb_id}</Badge>
                            )}
                            <div className="text-sm text-gray-600">
                              {protein.resolution != null && `Resolution: ${protein.resolution} Å | `}
                              {protein.method && `Method: ${protein.method} | `}
                              {protein.residues && `Residues: ${protein.residues}`}
                            </div>
                          </div>
                          <div className="flex space-x-2">
                            <Button size="sm" variant="outline" onClick={() => handleView(protein)}>
                              <Eye className="h-4 w-4 mr-1" />
                              View
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => handleDownload(protein)}>
                              <Download className="h-4 w-4 mr-1" />
                              Download
                            </Button>
                            <Button size="sm" variant="destructive" onClick={() => handleDeleteProtein(protein.id)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8">
                      <Atom className="h-16 w-16 text-gray-300 mx-auto mb-4" />
                      <p className="text-gray-500 mb-2">No proteins ready yet</p>
                      <p className="text-sm text-gray-400">Prepare proteins to make them ready for docking</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="visualize" className="space-y-6">
          <ProteinVisualization selectedProtein={selectedProteins[0] || null} fileContent={fileContentForView} />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ProteinPreparationWorkflow;