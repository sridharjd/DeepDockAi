import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { io, Socket } from 'socket.io-client';
import type { Socket as SocketType } from 'socket.io-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Upload, Database, Download, CheckCircle, XCircle, Clock, Loader2, Play, Eye, Atom } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useProteins, useCreateProtein, Protein } from '@/hooks/useProteins';
import FileUploader from '@/components/FileUploader';
import ProteinVisualization from '@/components/ProteinVisualization';
import { apiClient } from '@/lib/api';

interface ProteinPreparationWorkflowProps {
  organizationId?: string;
}

const ProteinPreparationWorkflow: React.FC<ProteinPreparationWorkflowProps> = ({ organizationId }) => {
  const [activeTab, setActiveTab] = useState('get');
  const [selectedProteins, setSelectedProteins] = useState<string[]>([]);
  const [socket, setSocket] = useState<SocketType | null>(null);
  const [pdbId, setPdbId] = useState('');
  const [proteinName, setProteinName] = useState('');
  const [description, setDescription] = useState('');
  const [uploadMethod, setUploadMethod] = useState('pdb');
  const [selectedChains, setSelectedChains] = useState<string[]>([]);
  const [processing, setProcessing] = useState(false);
  const [preparationSettings, setPreparationSettings] = useState({
    remove_water: true,
    add_hydrogens: true,
    assign_charges: true,
    remove_heteroatoms: false,
    optimize_side_chains: true,
    ph: 7.4,
    output_format: 'pdbqt' as 'pdbqt' | 'pdb' | 'mol2',
  });

  const { data: proteins = [], isLoading } = useProteins();
  const createProteinMutation = useCreateProtein();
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

    newSocket.on('preparation-update', (data: any) => {
      console.log('Protein preparation update:', data);
      toast({
        title: "Protein Update",
        description: `Protein ${data.proteinId} preparation ${data.status}`,
      });
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [user?.id, toast]);

  const handleCreateFromPdbId = async () => {
    if (!pdbId) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please enter a PDB ID",
      });
      return;
    }

    try {
      const proteinData = {
        name: proteinName || pdbId.toUpperCase(),
        pdb_id: pdbId.toUpperCase(),
        description: description || `Protein fetched from PDB: ${pdbId.toUpperCase()}`,
        preparation_settings: preparationSettings,
        selected_chains: selectedChains.length > 0 ? selectedChains : undefined,
      };

      await createProteinMutation.mutateAsync({
        proteins: [proteinData]
      });

      setPdbId('');
      setProteinName('');
      setDescription('');
      setSelectedChains([]);

      toast({
        title: "Success",
        description: "Protein fetched from PDB successfully",
      });
    } catch (error) {
      console.error('PDB fetch error:', error);
      toast({
        variant: "destructive",
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to fetch protein from PDB",
      });
    }
  };

  const handleFileUpload = (file: File) => {
    console.log('Protein file uploaded:', file.name);
    // TODO: Implement file upload logic
  };

  const handlePrepareSelected = async () => {
    if (selectedProteins.length === 0) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please select proteins to prepare",
      });
      return;
    }

    try {
      setProcessing(true);
      
      const response = await apiClient.request('/proteins/prepare', {
        method: 'POST',
        body: JSON.stringify({
          protein_ids: selectedProteins,
          preparation_settings: preparationSettings,
        }),
      });

      toast({
        title: "Success",
        description: `Preparation started for ${selectedProteins.length} protein(s)`,
      });

      setSelectedProteins([]);
    } catch (error) {
      console.error('Prepare proteins error:', error);
      toast({
        variant: "destructive",
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to prepare proteins",
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleDeleteProtein = async (proteinId: string) => {
    try {
      await apiClient.request(`/proteins/${proteinId}`, { method: 'DELETE' });
      toast({
        title: "Success",
        description: "Protein deleted successfully",
      });
    } catch (error) {
      console.error('Delete protein error:', error);
      toast({
        variant: "destructive",
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to delete protein",
      });
    }
  };

  // Filter proteins by status
  const pendingProteins = proteins.filter(protein => protein.preparation_status === 'pending');
  const readyProteins = proteins.filter(protein => protein.preparation_status === 'completed');

  return (
    <div className="space-y-6">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="get">Get Proteins</TabsTrigger>
          <TabsTrigger value="library">Library</TabsTrigger>
          <TabsTrigger value="preparation">Prepare</TabsTrigger>
          <TabsTrigger value="ready">Ready for Docking</TabsTrigger>
        </TabsList>

        <TabsContent value="get" className="space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Database className="h-5 w-5" />
                <span>Get Proteins</span>
              </CardTitle>
              <CardDescription>
                Fetch proteins from PDB database or upload protein files
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-4">
                <Label>Input Method</Label>
                <div className="flex space-x-4">
                  <Button
                    variant={uploadMethod === 'pdb' ? 'default' : 'outline'}
                    onClick={() => setUploadMethod('pdb')}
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

              {uploadMethod === 'pdb' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="pdb-id">PDB ID</Label>
                    <Input
                      id="pdb-id"
                      placeholder="e.g., 1HTM"
                      value={pdbId}
                      onChange={(e) => setPdbId(e.target.value.toUpperCase())}
                      className="bg-white/80"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="protein-name">Protein Name (Optional)</Label>
                    <Input
                      id="protein-name"
                      placeholder="Custom name for the protein"
                      value={proteinName}
                      onChange={(e) => setProteinName(e.target.value)}
                      className="bg-white/80"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="description">Description (Optional)</Label>
                    <Input
                      id="description"
                      placeholder="Protein description"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="bg-white/80"
                    />
                  </div>
                  <Button
                    onClick={handleCreateFromPdbId}
                    disabled={createProteinMutation.isPending}
                    className="w-full bg-blue-600 hover:bg-blue-700"
                  >
                    {createProteinMutation.isPending ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Fetching...
                      </>
                    ) : (
                      'Fetch from PDB'
                    )}
                  </Button>
                </div>
              )}

              {uploadMethod === 'file' && (
                <div className="space-y-4">
                  <FileUploader
                    acceptedTypes=".pdb,.pdbqt"
                    title="Upload Protein File"
                    description="Supported formats: .pdb, .pdbqt"
                    onFileUpload={handleFileUpload}
                  />
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="library" className="space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle>Protein Library</CardTitle>
              <CardDescription>
                Manage your proteins and select for preparation
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-8 w-8 animate-spin" />
                </div>
              ) : proteins.length === 0 ? (
                <div className="text-center py-8">
                  <Atom className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-lg text-gray-600">No proteins added yet</p>
                  <p className="text-sm text-gray-500">Start by adding proteins in the Get Proteins tab</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    {proteins.filter(protein => protein.preparation_status !== 'completed').map((protein) => (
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
                            <p>PDB: {protein.pdb_id || 'N/A'}</p>
                            {protein.resolution && <p>Resolution: {protein.resolution} Å</p>}
                            {protein.method && <p>Method: {protein.method}</p>}
                          </div>
                          <div className="flex space-x-2">
                            <Dialog>
                              <DialogTrigger asChild>
                                <Button variant="outline" size="sm">
                                  <Eye className="h-3 w-3" />
                                </Button>
                              </DialogTrigger>
                              <DialogContent className="max-w-4xl max-h-[80vh]">
                                <DialogHeader>
                                  <DialogTitle>{protein.name} - 3D Structure</DialogTitle>
                                </DialogHeader>
                                <ProteinVisualization proteinId={protein.id} />
                              </DialogContent>
                            </Dialog>
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => handleDeleteProtein(protein.id)}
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
                        id="remove-heteroatoms"
                        checked={preparationSettings.remove_heteroatoms}
                        onCheckedChange={(checked) =>
                          setPreparationSettings(prev => ({ ...prev, remove_heteroatoms: !!checked }))
                        }
                      />
                      <Label htmlFor="remove-heteroatoms">Remove heteroatoms</Label>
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
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Advanced Settings</h3>
                  <div className="space-y-3">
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
                        onValueChange={(value: 'pdbqt' | 'pdb' | 'mol2') =>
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
                    onClick={handlePrepareSelected}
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
                        Prepare Selected Proteins
                      </>
                    )}
                  </Button>
                ) : (
                  <p className="text-center text-gray-500 py-4">
                    No proteins selected. Go to the Library tab to select proteins for preparation.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ready" className="space-y-6">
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
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>PDB ID</TableHead>
                        <TableHead>Method</TableHead>
                        <TableHead>Resolution</TableHead>
                        <TableHead>Chains</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {readyProteins.map((protein) => (
                        <TableRow key={protein.id}>
                          <TableCell className="font-medium">{protein.name}</TableCell>
                          <TableCell>{protein.pdb_id || 'N/A'}</TableCell>
                          <TableCell>{protein.method || 'N/A'}</TableCell>
                          <TableCell>
                            {protein.resolution ? `${protein.resolution} Å` : 'N/A'}
                          </TableCell>
                          <TableCell>{protein.chains || 'N/A'}</TableCell>
                          <TableCell>
                            <div className="flex space-x-2">
                              <Dialog>
                                <DialogTrigger asChild>
                                  <Button variant="outline" size="sm">
                                    <Eye className="h-3 w-3" />
                                  </Button>
                                </DialogTrigger>
                                <DialogContent className="max-w-4xl max-h-[80vh]">
                                  <DialogHeader>
                                    <DialogTitle>{protein.name} - 3D Structure</DialogTitle>
                                  </DialogHeader>
                                  <ProteinVisualization proteinId={protein.id} />
                                </DialogContent>
                              </Dialog>
                              <Button variant="outline" size="sm">
                                <Download className="h-3 w-3" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ProteinPreparationWorkflow;
