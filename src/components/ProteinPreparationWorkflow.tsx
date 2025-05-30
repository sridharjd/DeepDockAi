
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
import { AlertCircle, Upload, Settings, Play, Download, CheckCircle, XCircle, Clock, Loader2, Database } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useProteins, useCreateProtein } from '@/hooks/useProteins';
import { useQueryClient } from '@tanstack/react-query';
import FileUploader from '@/components/FileUploader';

interface ProteinPreparationWorkflowProps {
  organizationId?: string;
}

const ProteinPreparationWorkflow: React.FC<ProteinPreparationWorkflowProps> = ({ organizationId }) => {
  const [activeTab, setActiveTab] = useState('upload');
  const [uploadMethod, setUploadMethod] = useState('pdb_id');
  const [pdbId, setPdbId] = useState('');
  const [proteinName, setProteinName] = useState('');
  const [proteinDescription, setProteinDescription] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [processing, setProcessing] = useState(false);
  const [selectedProteins, setSelectedProteins] = useState<string[]>([]);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [jobStatus, setJobStatus] = useState<string | null>(null);

  // Preparation settings
  const [preparationSettings, setPreparationSettings] = useState({
    remove_water: true,
    add_hydrogens: true,
    assign_charges: true,
    remove_heteroatoms: false,
    optimize_side_chains: false,
    ph: 7.4,
    output_format: 'pdbqt'
  });

  const { data: proteins = [], isLoading: isLoadingProteins } = useProteins();
  const createProtein = useCreateProtein();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  // Get proteins ready for docking (completed preparation)
  const readyProteins = proteins.filter(protein => protein.preparation_status === 'completed');

  const handlePdbFileUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      setProteinName(file.name.replace('.pdb', ''));
    };
    reader.readAsText(file);
  };

  useEffect(() => {
    const newSocket = io(import.meta.env.VITE_API_URL || 'http://localhost:5000', {
      transports: ['websocket'],
      withCredentials: true,
    });

    newSocket.on('connect', () => {
      console.log('Connected to WebSocket');
    });

    newSocket.on('disconnect', () => {
      console.log('Disconnected from WebSocket');
    });

    newSocket.on('job_status', (data: any) => {
      console.log('Job Status:', data);
      setJobStatus(data.status);
    });

    newSocket.on('preparation-update', (data: any) => {
      console.log('Preparation update:', data);
      toast({
        title: "Protein Update",
        description: `Protein ${data.proteinId} is now ${data.status}`,
      });
      queryClient.invalidateQueries({ queryKey: ['proteins'] });
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [queryClient, toast]);

  const handleCreateFromPdbId = async () => {
    if (!pdbId || !proteinName) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Please provide both PDB ID and protein name.',
      });
      return;
    }

    setProcessing(true);

    try {
      await createProtein.mutateAsync({
        proteins: [{
          name: proteinName,
          pdb_id: pdbId.toUpperCase(),
          description: proteinDescription,
          preparation_settings: preparationSettings,
        }]
      });

      setPdbId('');
      setProteinName('');
      setProteinDescription('');

      toast({
        title: 'Success',
        description: 'Protein created from PDB ID successfully!',
      });
    } catch (error: any) {
      console.error('Protein creation error:', error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.message || 'Failed to create protein.',
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleProcessSelected = async () => {
    if (selectedProteins.length === 0) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please select proteins to process",
      });
      return;
    }

    try {
      setProcessing(true);
      
      const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000/api'}/proteins/prepare`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
        },
        body: JSON.stringify({
          protein_ids: selectedProteins,
          preparation_settings: preparationSettings,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to start protein preparation');
      }

      const result = await response.json();
      
      toast({
        title: "Processing Started",
        description: `Started processing ${result.results.length} proteins`,
      });

      setSelectedProteins([]);
      queryClient.invalidateQueries({ queryKey: ['proteins'] });
    } catch (error: any) {
      console.error('Process proteins error:', error);
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to process proteins",
      });
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="upload">Get Proteins</TabsTrigger>
          <TabsTrigger value="library">Library</TabsTrigger>
          <TabsTrigger value="preparation">Prepare</TabsTrigger>
          <TabsTrigger value="staging">Ready for Docking</TabsTrigger>
          <TabsTrigger value="results">Results</TabsTrigger>
        </TabsList>

        <TabsContent value="upload" className="space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Database className="h-5 w-5" />
                <span>Get Proteins</span>
              </CardTitle>
              <CardDescription>Fetch proteins from RCSB PDB or upload PDB files</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-4">
                <Label>Input Method</Label>
                <div className="flex space-x-4">
                  <Button
                    variant={uploadMethod === 'pdb_id' ? 'default' : 'outline'}
                    onClick={() => setUploadMethod('pdb_id')}
                    size="sm"
                  >
                    PDB ID
                  </Button>
                  <Button
                    variant={uploadMethod === 'file' ? 'default' : 'outline'}
                    onClick={() => setUploadMethod('file')}
                    size="sm"
                  >
                    File Upload
                  </Button>
                </div>
              </div>

              {uploadMethod === 'pdb_id' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="pdb-id">PDB ID</Label>
                    <Input
                      id="pdb-id"
                      placeholder="e.g., 1HTM"
                      value={pdbId}
                      onChange={(e) => setPdbId(e.target.value)}
                      className="bg-white/80"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="protein-name">Protein Name</Label>
                    <Input
                      type="text"
                      id="protein-name"
                      placeholder="Enter protein name"
                      value={proteinName}
                      onChange={(e) => setProteinName(e.target.value)}
                      className="bg-white/80"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="protein-description">Description (Optional)</Label>
                    <Input
                      type="text"
                      id="protein-description"
                      placeholder="Enter protein description"
                      value={proteinDescription}
                      onChange={(e) => setProteinDescription(e.target.value)}
                      className="bg-white/80"
                    />
                  </div>
                  <Button
                    className="w-full bg-blue-600 hover:bg-blue-700"
                    onClick={handleCreateFromPdbId}
                    disabled={processing}
                  >
                    {processing ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Fetching...
                      </>
                    ) : (
                      'Fetch from RCSB PDB'
                    )}
                  </Button>
                </div>
              )}

              {uploadMethod === 'file' && (
                <div className="space-y-4">
                  <FileUploader
                    acceptedTypes=".pdb"
                    title="Upload PDB File"
                    description="Drag and drop your PDB file here"
                    onFileUpload={handlePdbFileUpload}
                  />
                  <div className="space-y-2">
                    <Label htmlFor="protein-name-file">Protein Name</Label>
                    <Input
                      type="text"
                      id="protein-name-file"
                      placeholder="Enter protein name"
                      value={proteinName}
                      onChange={(e) => setProteinName(e.target.value)}
                      className="bg-white/80"
                    />
                  </div>
                </div>
              )}

              {uploadProgress > 0 && (
                <Progress value={uploadProgress} className="mt-4" />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="library" className="space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle>Protein Library</CardTitle>
              <CardDescription>
                Manage your protein collection
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLoadingProteins ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-8 w-8 animate-spin" />
                </div>
              ) : proteins.length === 0 ? (
                <div className="text-center py-8">
                  <Database className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-lg text-gray-600">No proteins uploaded yet</p>
                  <p className="text-sm text-gray-500">Start by adding proteins in the Get Proteins tab</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-gray-600">
                      {proteins.length} protein{proteins.length !== 1 ? 's' : ''} in library
                    </p>
                    <Button
                      onClick={() => setSelectedProteins(proteins.filter(p => p.preparation_status === 'pending').map(p => p.id))}
                      variant="outline"
                      size="sm"
                    >
                      Select All Pending
                    </Button>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {proteins.map((protein) => (
                      <Card key={protein.id} className="relative">
                        <CardHeader className="pb-2">
                          <div className="flex items-start justify-between">
                            <div className="flex items-center space-x-2">
                              <Checkbox
                                checked={selectedProteins.includes(protein.id)}
                                onCheckedChange={(checked) => {
                                  if (checked) {
                                    setSelectedProteins([...selectedProteins, protein.id]);
                                  } else {
                                    setSelectedProteins(selectedProteins.filter(id => id !== protein.id));
                                  }
                                }}
                              />
                              <CardTitle className="text-sm">{protein.name}</CardTitle>
                            </div>
                            <Badge
                              variant={
                                protein.preparation_status === 'completed' ? 'default' :
                                protein.preparation_status === 'processing' ? 'secondary' :
                                protein.preparation_status === 'failed' ? 'destructive' : 'outline'
                              }
                            >
                              {protein.preparation_status}
                            </Badge>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-2">
                          <div className="text-xs space-y-1">
                            {protein.pdb_id && <p>PDB ID: {protein.pdb_id}</p>}
                            {protein.resolution && <p>Resolution: {protein.resolution}Å</p>}
                            {protein.method && <p>Method: {protein.method}</p>}
                            {protein.chains && <p>Chains: {protein.chains}</p>}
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
                <Settings className="h-5 w-5" />
                <span>Protein Preparation</span>
              </CardTitle>
              <CardDescription>
                Configure preparation settings and process selected proteins
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid gap-6 md:grid-cols-2">
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Processing Options</h3>
                  <div className="space-y-3">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="remove-water-protein"
                        checked={preparationSettings.remove_water}
                        onCheckedChange={(checked) =>
                          setPreparationSettings(prev => ({ ...prev, remove_water: !!checked }))
                        }
                      />
                      <Label htmlFor="remove-water-protein">Remove water molecules</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="add-hydrogens-protein"
                        checked={preparationSettings.add_hydrogens}
                        onCheckedChange={(checked) =>
                          setPreparationSettings(prev => ({ ...prev, add_hydrogens: !!checked }))
                        }
                      />
                      <Label htmlFor="add-hydrogens-protein">Add hydrogens</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="assign-charges-protein"
                        checked={preparationSettings.assign_charges}
                        onCheckedChange={(checked) =>
                          setPreparationSettings(prev => ({ ...prev, assign_charges: !!checked }))
                        }
                      />
                      <Label htmlFor="assign-charges-protein">Assign partial charges</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="remove-heteroatoms"
                        checked={preparationSettings.remove_heteroatoms}
                        onCheckedChange={(checked) =>
                          setPreparationSettings(prev => ({ ...prev, remove_heteroatoms: !!checked }))
                        }
                      />
                      <Label htmlFor="remove-heteroatoms">Remove heteroatoms</Label>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Advanced Settings</h3>
                  <div className="space-y-3">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="optimize-side-chains"
                        checked={preparationSettings.optimize_side_chains}
                        onCheckedChange={(checked) =>
                          setPreparationSettings(prev => ({ ...prev, optimize_side_chains: !!checked }))
                        }
                      />
                      <Label htmlFor="optimize-side-chains">Optimize side chains</Label>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="ph-value-protein">pH Value</Label>
                      <Input
                        id="ph-value-protein"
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
                          <SelectItem value="pdbqt">PDBQT</SelectItem>
                          <SelectItem value="pdb">PDB</SelectItem>
                          <SelectItem value="mol2">MOL2</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              </div>

              <Separator />

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold">Selected Proteins</h3>
                  <Badge variant="secondary">
                    {selectedProteins.length} selected
                  </Badge>
                </div>

                {selectedProteins.length > 0 ? (
                  <Button
                    onClick={handleProcessSelected}
                    disabled={processing}
                    className="w-full bg-blue-600 hover:bg-blue-700"
                  >
                    {processing ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4 mr-2" />
                        Process Selected Proteins
                      </>
                    )}
                  </Button>
                ) : (
                  <p className="text-center text-gray-500 py-4">
                    No proteins selected. Go to the Library tab to select proteins for processing.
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
                Prepared proteins ready for molecular docking
              </CardDescription>
            </CardHeader>
            <CardContent>
              {readyProteins.length === 0 ? (
                <div className="text-center py-8">
                  <Clock className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-lg text-gray-600">No proteins ready for docking</p>
                  <p className="text-sm text-gray-500">
                    Process proteins in the Prepare tab to make them available for docking
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-gray-600">
                      {readyProteins.length} protein{readyProteins.length !== 1 ? 's' : ''} ready for docking
                    </p>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {readyProteins.map((protein) => (
                      <Card key={protein.id} className="border-green-200">
                        <CardHeader className="pb-2">
                          <div className="flex items-start justify-between">
                            <CardTitle className="text-sm">{protein.name}</CardTitle>
                            <Badge className="bg-green-100 text-green-700">
                              <CheckCircle className="h-3 w-3 mr-1" />
                              Ready
                            </Badge>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-2">
                          <div className="text-xs space-y-1">
                            {protein.pdb_id && <p>PDB ID: {protein.pdb_id}</p>}
                            {protein.resolution && <p>Resolution: {protein.resolution}Å</p>}
                            {protein.method && <p>Method: {protein.method}</p>}
                            {protein.chains && <p>Chains: {protein.chains}</p>}
                          </div>
                          <div className="flex space-x-2">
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

        <TabsContent value="results" className="space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle>Processing Results</CardTitle>
              <CardDescription>View preparation results and analysis</CardDescription>
            </CardHeader>
            <CardContent>
              {jobStatus ? (
                <p>Job Status: {jobStatus}</p>
              ) : (
                <p>Preparation results will be displayed here.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ProteinPreparationWorkflow;
