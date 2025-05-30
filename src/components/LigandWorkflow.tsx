
import React, { useState, useEffect } from 'react';
import { io, Socket } from 'socket.io-client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import { AlertCircle, Upload, Settings, Play, Download, CheckCircle, XCircle, Clock, Loader2, Database, Atom, Eye } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useLigands, useCreateLigand, useDeleteLigand, useFetchFromPubChem, useProcessLigands, Ligand } from '@/hooks/useLigands';
import FileUploader from '@/components/FileUploader';
import LigandVisualization from '@/components/LigandVisualization';

const LigandWorkflow = () => {
  const [activeTab, setActiveTab] = useState('upload');
  const [selectedLigands, setSelectedLigands] = useState<string[]>([]);
  const [filters, setFilters] = useState({
    molecular_weight: { min: 0, max: 1000 },
    logp: { min: -5, max: 10 },
    hbd: { max: 10 },
    hba: { max: 10 },
    rotatable_bonds: { max: 20 },
    tpsa: { max: 200 },
    lipinski_compliant: true,
  });
  const [socket, setSocket] = useState<Socket | null>(null);
  const [preparationSettings, setPreparationSettings] = useState({
    remove_water: true,
    add_hydrogens: true,
    assign_charges: true,
    ph: 7.4,
    optimize_geometry: true,
    output_format: 'PDBQT',
  });
  const [processing, setProcessing] = useState(false);
  const [uploadMethod, setUploadMethod] = useState('file');
  const [pubchemCid, setPubchemCid] = useState('');
  const [ligandName, setLigandName] = useState('');
  const [smilesString, setSmilesString] = useState('');
  const [selectedLigandForVisualization, setSelectedLigandForVisualization] = useState<Ligand | null>(null);

  const { data: ligands = [], isLoading } = useLigands();
  const createLigandMutation = useCreateLigand();
  const deleteLigandMutation = useDeleteLigand();
  const fetchFromPubChemMutation = useFetchFromPubChem();
  const processLigandsMutation = useProcessLigands();
  const { toast } = useToast();
  const { user } = useAuth();

  useEffect(() => {
    const newSocket = io(import.meta.env.VITE_API_URL || 'http://localhost:5000', {
      transports: ['websocket']
    });

    newSocket.on('connect', () => {
      console.log('Connected to WebSocket');
      if (user?.id) {
        newSocket.emit('join', user.id);
      }
    });

    newSocket.on('ligandStatusUpdate', (data: any) => {
      console.log('Ligand status update:', data);
      toast({
        title: "Ligand Update",
        description: `Ligand ${data.ligand_id} is now ${data.status}`,
      });
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [user?.id, toast]);

  const handleFileUpload = (file: File) => {
    console.log('File uploaded:', file.name);
  };

  const handleCreateFromPubChem = async () => {
    if (!pubchemCid) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please enter a PubChem CID",
      });
      return;
    }

    try {
      const result = await fetchFromPubChemMutation.mutateAsync({
        cid: pubchemCid,
        name: ligandName || undefined,
      });
      
      if (result && typeof result === 'object' && 'error' in result) {
        throw new Error(result.error as string);
      }
      
      setPubchemCid('');
      setLigandName('');
      
      toast({
        title: "Success",
        description: "Ligand fetched from PubChem successfully",
      });
    } catch (error) {
      console.error('PubChem fetch error:', error);
      toast({
        variant: "destructive",
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to fetch ligand from PubChem",
      });
    }
  };

  const handleCreateFromSmiles = async () => {
    if (!smilesString || !ligandName) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please enter both SMILES string and ligand name",
      });
      return;
    }

    try {
      await createLigandMutation.mutateAsync({
        name: ligandName,
        smiles_string: smilesString,
        preparation_status: 'pending',
        preparation_settings: {},
      });
      setSmilesString('');
      setLigandName('');
    } catch (error) {
      console.error('SMILES creation error:', error);
    }
  };

  const handleDeleteLigand = async (ligandId: string) => {
    try {
      await deleteLigandMutation.mutateAsync(ligandId);
    } catch (error) {
      console.error('Delete ligand error:', error);
    }
  };

  const handleProcessSelected = async () => {
    if (selectedLigands.length === 0) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please select ligands to process",
      });
      return;
    }

    try {
      setProcessing(true);
      await processLigandsMutation.mutateAsync({
        ligand_ids: selectedLigands,
        filters,
        preparation_settings: preparationSettings,
      });
      setSelectedLigands([]);
    } catch (error) {
      console.error('Process ligands error:', error);
    } finally {
      setProcessing(false);
    }
  };

  const filteredLigands = ligands.filter(ligand => {
    if (filters.molecular_weight && ligand.molecular_weight !== null && ligand.molecular_weight !== undefined) {
      const mw = Number(ligand.molecular_weight);
      if (isNaN(mw) || mw < filters.molecular_weight.min || mw > filters.molecular_weight.max) {
        return false;
      }
    }
    if (filters.logp && ligand.logp !== null && ligand.logp !== undefined) {
      const logp = Number(ligand.logp);
      if (isNaN(logp) || logp < filters.logp.min || logp > filters.logp.max) {
        return false;
      }
    }
    if (filters.lipinski_compliant && !ligand.lipinski_compliant) {
      return false;
    }
    return true;
  });

  // Get ligands ready for docking (completed preparation)
  const readyLigands = ligands.filter(ligand => ligand.preparation_status === 'completed');

  return (
    <div className="space-y-6">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="upload">Get Ligands</TabsTrigger>
          <TabsTrigger value="library">Library</TabsTrigger>
          <TabsTrigger value="preparation">Prepare</TabsTrigger>
          <TabsTrigger value="staging">Ready for Docking</TabsTrigger>
          <TabsTrigger value="visualization">Visualization</TabsTrigger>
        </TabsList>

        <TabsContent value="upload" className="space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Database className="h-5 w-5" />
                <span>Get Ligands</span>
              </CardTitle>
              <CardDescription>
                Upload ligand files, fetch from PubChem, or input SMILES strings
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-4">
                <Label>Input Method</Label>
                <div className="flex space-x-4">
                  <Button
                    variant={uploadMethod === 'file' ? 'default' : 'outline'}
                    onClick={() => setUploadMethod('file')}
                    size="sm"
                  >
                    File Upload
                  </Button>
                  <Button
                    variant={uploadMethod === 'pubchem' ? 'default' : 'outline'}
                    onClick={() => setUploadMethod('pubchem')}
                    size="sm"
                  >
                    PubChem
                  </Button>
                  <Button
                    variant={uploadMethod === 'smiles' ? 'default' : 'outline'}
                    onClick={() => setUploadMethod('smiles')}
                    size="sm"
                  >
                    SMILES
                  </Button>
                </div>
              </div>

              {uploadMethod === 'file' && (
                <div className="space-y-4">
                  <FileUploader
                    acceptedTypes=".mol,.sdf,.mol2,.pdb"
                    title="Upload Ligand File"
                    description="Supported formats: .mol, .sdf, .mol2, .pdb"
                    onFileUpload={handleFileUpload}
                  />
                </div>
              )}

              {uploadMethod === 'pubchem' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="pubchem-cid">PubChem CID</Label>
                    <Input
                      id="pubchem-cid"
                      placeholder="e.g., 2244"
                      value={pubchemCid}
                      onChange={(e) => setPubchemCid(e.target.value)}
                      className="bg-white/80"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ligand-name">Ligand Name (Optional)</Label>
                    <Input
                      id="ligand-name"
                      placeholder="Custom name for the ligand"
                      value={ligandName}
                      onChange={(e) => setLigandName(e.target.value)}
                      className="bg-white/80"
                    />
                  </div>
                  <Button
                    onClick={handleCreateFromPubChem}
                    disabled={fetchFromPubChemMutation.isPending}
                    className="w-full bg-blue-600 hover:bg-blue-700"
                  >
                    {fetchFromPubChemMutation.isPending ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Fetching...
                      </>
                    ) : (
                      'Fetch from PubChem'
                    )}
                  </Button>
                </div>
              )}

              {uploadMethod === 'smiles' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="smiles-string">SMILES String</Label>
                    <Input
                      id="smiles-string"
                      placeholder="e.g., CCO"
                      value={smilesString}
                      onChange={(e) => setSmilesString(e.target.value)}
                      className="bg-white/80"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ligand-name-smiles">Ligand Name</Label>
                    <Input
                      id="ligand-name-smiles"
                      placeholder="Enter ligand name"
                      value={ligandName}
                      onChange={(e) => setLigandName(e.target.value)}
                      className="bg-white/80"
                    />
                  </div>
                  <Button
                    onClick={handleCreateFromSmiles}
                    disabled={createLigandMutation.isPending}
                    className="w-full bg-blue-600 hover:bg-blue-700"
                  >
                    {createLigandMutation.isPending ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Creating...
                      </>
                    ) : (
                      'Create from SMILES'
                    )}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="library" className="space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle>Ligand Library</CardTitle>
              <CardDescription>
                Manage your ligand collection and apply molecular filters
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-8 w-8 animate-spin" />
                </div>
              ) : ligands.length === 0 ? (
                <div className="text-center py-8">
                  <Atom className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-lg text-gray-600">No ligands uploaded yet</p>
                  <p className="text-sm text-gray-500">Start by adding ligands in the Get Ligands tab</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-gray-600">
                      Showing {filteredLigands.length} of {ligands.length} ligands
                    </p>
                    <Button
                      onClick={() => setSelectedLigands(filteredLigands.map(l => l.id))}
                      variant="outline"
                      size="sm"
                    >
                      Select All Filtered
                    </Button>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {filteredLigands.map((ligand) => (
                      <Card key={ligand.id} className="relative">
                        <CardHeader className="pb-2">
                          <div className="flex items-start justify-between">
                            <div className="flex items-center space-x-2">
                              <Checkbox
                                checked={selectedLigands.includes(ligand.id)}
                                onCheckedChange={(checked) => {
                                  if (checked) {
                                    setSelectedLigands([...selectedLigands, ligand.id]);
                                  } else {
                                    setSelectedLigands(selectedLigands.filter(id => id !== ligand.id));
                                  }
                                }}
                              />
                              <CardTitle className="text-sm">{ligand.name}</CardTitle>
                            </div>
                            <Badge
                              variant={
                                ligand.preparation_status === 'completed' ? 'default' :
                                ligand.preparation_status === 'processing' ? 'secondary' :
                                ligand.preparation_status === 'failed' ? 'destructive' : 'outline'
                              }
                            >
                              {ligand.preparation_status}
                            </Badge>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-2">
                          <div className="text-xs space-y-1">
                            {ligand.molecular_weight !== null && ligand.molecular_weight !== undefined && !isNaN(Number(ligand.molecular_weight)) && (
                              <p>MW: {Number(ligand.molecular_weight).toFixed(2)} Da</p>
                            )}
                            {ligand.logp !== null && ligand.logp !== undefined && !isNaN(Number(ligand.logp)) && (
                              <p>LogP: {Number(ligand.logp).toFixed(2)}</p>
                            )}
                            {ligand.hbd !== null && ligand.hba !== null && (
                              <p>H-bonds: {ligand.hbd}/{ligand.hba}</p>
                            )}
                          </div>
                          <div className="flex space-x-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setSelectedLigandForVisualization(ligand)}
                            >
                              <Eye className="h-3 w-3" />
                            </Button>
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => handleDeleteLigand(ligand.id)}
                              disabled={deleteLigandMutation.isPending}
                            >
                              Delete
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="preparation" className="space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Play className="h-5 w-5" />
                <span>Ligand Preparation</span>
              </CardTitle>
              <CardDescription>
                Configure preparation settings and process selected ligands
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid gap-6 md:grid-cols-2">
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Processing Options</h3>
                  <div className="space-y-3">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="remove-water"
                        checked={preparationSettings.remove_water}
                        onCheckedChange={(checked) =>
                          setPreparationSettings(prev => ({ ...prev, remove_water: !!checked }))
                        }
                      />
                      <Label htmlFor="remove-water">Remove water molecules</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="add-hydrogens"
                        checked={preparationSettings.add_hydrogens}
                        onCheckedChange={(checked) =>
                          setPreparationSettings(prev => ({ ...prev, add_hydrogens: !!checked }))
                        }
                      />
                      <Label htmlFor="add-hydrogens">Add hydrogens</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="assign-charges"
                        checked={preparationSettings.assign_charges}
                        onCheckedChange={(checked) =>
                          setPreparationSettings(prev => ({ ...prev, assign_charges: !!checked }))
                        }
                      />
                      <Label htmlFor="assign-charges">Assign partial charges</Label>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Advanced Settings</h3>
                  <div className="space-y-3">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="optimize-geometry"
                        checked={preparationSettings.optimize_geometry}
                        onCheckedChange={(checked) =>
                          setPreparationSettings(prev => ({ ...prev, optimize_geometry: !!checked }))
                        }
                      />
                      <Label htmlFor="optimize-geometry">Optimize 3D geometry</Label>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="ph-value">pH Value</Label>
                      <Input
                        id="ph-value"
                        type="number"
                        step="0.1"
                        min="0"
                        max="14"
                        value={preparationSettings.ph}
                        onChange={(e) =>
                          setPreparationSettings(prev => ({ ...prev, ph: parseFloat(e.target.value) }))
                        }
                        className="bg-white/80"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Output Format</Label>
                      <Select
                        value={preparationSettings.output_format}
                        onValueChange={(value) =>
                          setPreparationSettings(prev => ({ ...prev, output_format: value }))
                        }
                      >
                        <SelectTrigger className="bg-white/80">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="PDBQT">PDBQT</SelectItem>
                          <SelectItem value="SDF">SDF</SelectItem>
                          <SelectItem value="MOL2">MOL2</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              </div>

              <Separator />

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold">Selected Ligands</h3>
                  <Badge variant="secondary">
                    {selectedLigands.length} selected
                  </Badge>
                </div>

                {selectedLigands.length > 0 ? (
                  <Button
                    onClick={handleProcessSelected}
                    disabled={processing || processLigandsMutation.isPending}
                    className="w-full bg-blue-600 hover:bg-blue-700"
                  >
                    {processing || processLigandsMutation.isPending ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4 mr-2" />
                        Process Selected Ligands
                      </>
                    )}
                  </Button>
                ) : (
                  <p className="text-center text-gray-500 py-4">
                    No ligands selected. Go to the Library tab to select ligands for processing.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="staging" className="space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <CheckCircle className="h-5 w-5 text-green-600" />
                <span>Ready for Docking</span>
              </CardTitle>
              <CardDescription>
                Prepared ligands ready for molecular docking
              </CardDescription>
            </CardHeader>
            <CardContent>
              {readyLigands.length === 0 ? (
                <div className="text-center py-8">
                  <Clock className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-lg text-gray-600">No ligands ready for docking</p>
                  <p className="text-sm text-gray-500">
                    Process ligands in the Prepare tab to make them available for docking
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-gray-600">
                      {readyLigands.length} ligand{readyLigands.length !== 1 ? 's' : ''} ready for docking
                    </p>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {readyLigands.map((ligand) => (
                      <Card key={ligand.id} className="border-green-200">
                        <CardHeader className="pb-2">
                          <div className="flex items-start justify-between">
                            <CardTitle className="text-sm">{ligand.name}</CardTitle>
                            <Badge className="bg-green-100 text-green-700">
                              <CheckCircle className="h-3 w-3 mr-1" />
                              Ready
                            </Badge>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-2">
                          <div className="text-xs space-y-1">
                            {ligand.molecular_weight !== null && ligand.molecular_weight !== undefined && !isNaN(Number(ligand.molecular_weight)) && (
                              <p>MW: {Number(ligand.molecular_weight).toFixed(2)} Da</p>
                            )}
                            {ligand.logp !== null && ligand.logp !== undefined && !isNaN(Number(ligand.logp)) && (
                              <p>LogP: {Number(ligand.logp).toFixed(2)}</p>
                            )}
                            {ligand.hbd !== null && ligand.hba !== null && (
                              <p>H-bonds: {ligand.hbd}/{ligand.hba}</p>
                            )}
                          </div>
                          <div className="flex space-x-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setSelectedLigandForVisualization(ligand)}
                            >
                              <Eye className="h-3 w-3" />
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                            >
                              <Download className="h-3 w-3" />
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="visualization" className="space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle>3D Visualization</CardTitle>
              <CardDescription>
                View 3D structure of selected ligands
              </CardDescription>
            </CardHeader>
            <CardContent>
              {selectedLigandForVisualization ? (
                <LigandVisualization
                  ligandId={selectedLigandForVisualization.id}
                  smilesString={selectedLigandForVisualization.smiles_string}
                />
              ) : (
                <div className="text-center py-8">
                  <Atom className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-lg text-gray-600">No ligand selected</p>
                  <p className="text-sm text-gray-500">
                    Select a ligand from the Library tab to view its 3D structure
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default LigandWorkflow;
