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
import ProteinFilters from '@/components/ProteinFilters';
import ProteinTable from '@/components/ProteinTable';
import ProteinVisualization from '@/components/ProteinVisualization';

interface ProteinPreparationWorkflowProps {
  organizationId?: string;
}

const ProteinPreparationWorkflow: React.FC<ProteinPreparationWorkflowProps> = ({ organizationId }) => {
  const [activeTab, setActiveTab] = useState('upload');
  const [pdbData, setPdbData] = useState<string | null>(null);
  const [proteinName, setProteinName] = useState('');
  const [proteinDescription, setProteinDescription] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [processing, setProcessing] = useState(false);
  const [ligandType, setLigandType] = useState('small_molecule');
  const [ligandFile, setLigandFile] = useState<File | null>(null);
  const [ligandNameInput, setLigandNameInput] = useState('');
  const [ligands, setLigands] = useState<any[]>([]);
  const [selectedLigands, setSelectedLigands] = useState<string[]>([]);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [jobStatus, setJobStatus] = useState<string | null>(null);

  const { data: proteins, isLoading: isLoadingProteins } = useProteins();
  const createProtein = useCreateProtein();
  // const updateProtein = useUpdateProtein();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const handlePdbFileUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      setPdbData(content);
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

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, []);

  const handleProteinUpload = async () => {
    if (!pdbData || !proteinName) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Please upload PDB data and provide a protein name.',
      });
      return;
    }

    setProcessing(true);
    setUploadProgress(0);

    try {
      const proteinData = {
        name: proteinName,
        description: proteinDescription,
        pdb_data: pdbData,
        ligand_type: ligandType,
        organization_id: organizationId,
      };

      const createdProtein = await createProtein.mutateAsync(proteinData);

      toast({
        title: 'Success',
        description: 'Protein uploaded successfully!',
      });

      setActiveTab('ligands');
    } catch (error: any) {
      console.error('Protein upload error:', error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.message || 'Failed to upload protein.',
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleLigandFileUpload = (file: File) => {
    setLigandFile(file);
    setLigandNameInput(file.name.split('.')[0]);
  };

  const handleLigandAdd = () => {
    if (ligandNameInput && ligandFile) {
      setLigands([...ligands, { name: ligandNameInput, file: ligandFile }]);
      setLigandFile(null);
      setLigandNameInput('');
      toast({
        title: 'Success',
        description: 'Ligand added to the list.',
      });
    } else {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Please provide a ligand name and upload a file.',
      });
    }
  };

  const handleLigandSelect = (ligandId: string) => {
    setSelectedLigands((prevSelected) =>
      prevSelected.includes(ligandId)
        ? prevSelected.filter((id) => id !== ligandId)
        : [...prevSelected, ligandId]
    );
  };

  const handleStartDocking = async () => {
    if (selectedLigands.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Please select at least one ligand to start docking.',
      });
      return;
    }

    setProcessing(true);
    try {
      // Simulate starting the docking process
      await new Promise((resolve) => setTimeout(resolve, 2000));

      toast({
        title: 'Docking Started',
        description: 'Docking process initiated successfully!',
      });

      setActiveTab('results');
    } catch (error: any) {
      console.error('Docking error:', error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.message || 'Failed to start docking.',
      });
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Workflow Steps */}
      <Card className="border-0 bg-white/60 backdrop-blur-sm">
        <CardContent className="p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <div className={`flex items-center justify-center w-10 h-10 rounded-full ${activeTab === 'upload' ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}>
                <Upload className="h-5 w-5" />
              </div>
              <div>
                <p className="font-medium">Upload Protein</p>
                <p className="text-sm text-gray-500">Upload PDB file and set protein details</p>
              </div>
            </div>

            <div className="flex items-center space-x-4">
              <div className={`flex items-center justify-center w-10 h-10 rounded-full ${activeTab === 'ligands' ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}>
                <Database className="h-5 w-5" />
              </div>
              <div>
                <p className="font-medium">Add Ligands</p>
                <p className="text-sm text-gray-500">Upload ligand files for docking</p>
              </div>
            </div>

            <div className="flex items-center space-x-4">
              <div className={`flex items-center justify-center w-10 h-10 rounded-full ${activeTab === 'docking' ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}>
                <Play className="h-5 w-5" />
              </div>
              <div>
                <p className="font-medium">Start Docking</p>
                <p className="text-sm text-gray-500">Select ligands and start the docking process</p>
              </div>
            </div>

            <div className="flex items-center space-x-4">
              <div className={`flex items-center justify-center w-10 h-10 rounded-full ${activeTab === 'results' ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}>
                <Download className="h-5 w-5" />
              </div>
              <div>
                <p className="font-medium">View Results</p>
                <p className="text-sm text-gray-500">Analyze docking results and download files</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="upload">Upload Protein</TabsTrigger>
          <TabsTrigger value="ligands">Add Ligands</TabsTrigger>
          <TabsTrigger value="docking">Start Docking</TabsTrigger>
          <TabsTrigger value="results">View Results</TabsTrigger>
        </TabsList>

        <TabsContent value="upload" className="space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle>Upload Protein Structure</CardTitle>
              <CardDescription>Upload your protein structure in PDB format.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <FileUploader
                acceptedTypes=".pdb"
                title="Upload PDB File"
                description="Drag and drop your PDB file here"
                onFileUpload={handlePdbFileUpload}
              />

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
                <Label htmlFor="protein-description">Protein Description</Label>
                <Input
                  type="text"
                  id="protein-description"
                  placeholder="Enter protein description (optional)"
                  value={proteinDescription}
                  onChange={(e) => setProteinDescription(e.target.value)}
                  className="bg-white/80"
                />
              </div>

              <div className="space-y-2">
                <Label>Ligand Type</Label>
                <Select value={ligandType} onValueChange={setLigandType}>
                  <SelectTrigger className="w-full bg-white/80">
                    <SelectValue placeholder="Select ligand type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="small_molecule">Small Molecule</SelectItem>
                    <SelectItem value="peptide">Peptide</SelectItem>
                    <SelectItem value="dna">DNA</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <Button
                className="w-full bg-blue-600 hover:bg-blue-700"
                onClick={handleProteinUpload}
                disabled={processing}
              >
                {processing ? 'Uploading...' : 'Upload Protein'}
              </Button>

              {uploadProgress > 0 && (
                <Progress value={uploadProgress} className="mt-4" />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ligands" className="space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle>Add Ligands for Docking</CardTitle>
              <CardDescription>Upload ligand files to prepare for docking.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <FileUploader
                acceptedTypes=".mol2,.sdf,.pdbqt"
                title="Upload Ligand File"
                description="Supported formats: .mol2, .sdf, .pdbqt"
                onFileUpload={handleLigandFileUpload}
              />

              <div className="space-y-2">
                <Label htmlFor="ligand-name">Ligand Name</Label>
                <Input
                  type="text"
                  id="ligand-name"
                  placeholder="Enter ligand name"
                  value={ligandNameInput}
                  onChange={(e) => setLigandNameInput(e.target.value)}
                  className="bg-white/80"
                />
              </div>

              <Button
                className="w-full bg-blue-600 hover:bg-blue-700"
                onClick={handleLigandAdd}
                disabled={!ligandNameInput || !ligandFile}
              >
                Add Ligand
              </Button>

              {ligands.length > 0 && (
                <div className="space-y-4 mt-4">
                  <h3 className="text-lg font-semibold">Uploaded Ligands</h3>
                  <ul className="list-none space-y-2">
                    {ligands.map((ligand, index) => (
                      <li key={index} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <span>{ligand.name}</span>
                        <span>{ligand.file.name}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="docking" className="space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle>Start Molecular Docking</CardTitle>
              <CardDescription>Select ligands and start the docking process.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {ligands.length > 0 ? (
                <>
                  <h3 className="text-lg font-semibold">Select Ligands</h3>
                  <ul className="list-none space-y-2">
                    {ligands.map((ligand, index) => (
                      <li key={index} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <div className="flex items-center space-x-3">
                          <input
                            type="checkbox"
                            id={`ligand-${index}`}
                            checked={selectedLigands.includes(ligand.name)}
                            onChange={() => handleLigandSelect(ligand.name)}
                            className="rounded"
                          />
                          <label htmlFor={`ligand-${index}`} className="cursor-pointer">
                            {ligand.name}
                          </label>
                        </div>
                        <span>{ligand.file.name}</span>
                      </li>
                    ))}
                  </ul>

                  <Button
                    className="w-full bg-blue-600 hover:bg-blue-700"
                    onClick={handleStartDocking}
                    disabled={processing || selectedLigands.length === 0}
                  >
                    {processing ? 'Processing...' : 'Start Docking'}
                  </Button>
                </>
              ) : (
                <div className="text-center py-8">
                  <AlertCircle className="h-10 w-10 text-gray-400 mx-auto mb-4" />
                  <p className="text-lg text-gray-600">No ligands uploaded. Please upload ligands to start docking.</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="results" className="space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle>Docking Results</CardTitle>
              <CardDescription>View and analyze the results of the molecular docking process.</CardDescription>
            </CardHeader>
            <CardContent>
              {jobStatus ? (
                <p>Job Status: {jobStatus}</p>
              ) : (
                <p>Docking results will be displayed here.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ProteinPreparationWorkflow;
