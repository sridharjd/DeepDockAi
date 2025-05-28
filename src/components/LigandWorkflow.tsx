import React, { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Upload, Database, Filter, Atom, CheckCircle, Play, Loader2, Trash2, Edit } from 'lucide-react';
import { useLigands, useCreateLigand, useFetchFromPubChem, useProcessLigands } from '@/hooks/useLigands';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import FileUploader from '@/components/FileUploader';
import MolecularFilters from '@/components/MolecularFilters';
import LigandTable from '@/components/LigandTable';
import { io } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';

interface UploadedLigand {
  name: string;
  pubchem_id?: string;
  smiles_string?: string;
  source: 'file' | 'pubchem' | 'smiles';
}

const LigandWorkflow = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth(); // Add useAuth hook
  const [activeTab, setActiveTab] = useState('upload');
  const [uploadedLigands, setUploadedLigands] = useState<UploadedLigand[]>([]);
  const [pubchemId, setPubchemId] = useState('');
  const [smilesString, setSmilesString] = useState('');
  const [ligandName, setLigandName] = useState('');
  const [selectedLigands, setSelectedLigands] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [editingLigandIndex, setEditingLigandIndex] = useState<number | null>(null);
  const [filters, setFilters] = useState({
    mw_min: '',
    mw_max: '',
    logp_min: '',
    logp_max: '',
    hbd_max: '',
    hba_max: '',
    rotatable_bonds_max: '',
    lipinski_compliant: false,
  });

  const { data: ligands, isLoading: ligandsLoading } = useLigands();
  const createLigand = useCreateLigand();
  const fetchFromPubChem = useFetchFromPubChem();
  const processLigands = useProcessLigands();
  const { toast } = useToast();

  useEffect(() => {
    if (!user) return; // Prevent Socket.IO connection if user is not authenticated

    const socket = io('http://localhost:5000', {
      withCredentials: true,
    });

    socket.on('connect', () => {
      console.log('Connected to Socket.IO');
      socket.emit('join', user.id);
    });

    socket.on('ligandStatusUpdate', ({ ligand_id, status }) => {
      queryClient.invalidateQueries({ queryKey: ['ligands'] });
      toast({
        title: `Ligand ${ligand_id}`,
        description: `Status updated to ${status}`,
      });
    });

    return () => {
      socket.disconnect();
    };
  }, [queryClient, user]);

  // Basic SMILES validation
  const isValidSmiles = (smiles: string) => {
    const smilesRegex = /^[A-Za-z0-9@+\-\[\]\(\)\\\/=]+$/;
    return smilesRegex.test(smiles);
  };

  // Validate CSV format
  const validateCSV = (text: string) => {
    const lines = text.split('\n').map(line => line.trim()).filter(line => line);
    if (lines.length < 2) return { valid: false, error: 'CSV must have at least one data row' };
    
    const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
    if (!headers.includes('name')) {
      return { valid: false, error: 'CSV must include a "name" column' };
    }
    return { valid: true, error: '' };
  };

  const handleFileUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const validation = validateCSV(text);
      if (!validation.valid) {
        toast({
          variant: 'destructive',
          title: 'Invalid CSV',
          description: validation.error,
        });
        return;
      }

      const lines = text.split('\n').slice(1);
      const newLigands: UploadedLigand[] = [];
      lines.forEach((line, index) => {
        const [name, cid, smiles] = line.split(',').map(s => s.trim());
        if (name) {
          if (smiles && !isValidSmiles(smiles)) {
            toast({
              variant: 'destructive',
              title: 'Invalid SMILES',
              description: `Invalid SMILES string in row ${index + 2}`,
            });
            return;
          }
          newLigands.push({
            name,
            pubchem_id: cid || undefined,
            smiles_string: smiles || undefined,
            source: 'file',
          });
        }
      });

      setUploadedLigands(prev => [...prev, ...newLigands]);
      setShowFilters(true);
      toast({
        title: 'Success',
        description: `Uploaded ${newLigands.length} valid ligands`,
      });
    };
    reader.readAsText(file);
  };

  const handlePubChemFetch = async () => {
    if (!pubchemId.trim() || !/^\d+$/.test(pubchemId.trim())) {
      toast({
        variant: 'destructive',
        title: 'Invalid CID',
        description: 'PubChem CID must be a number',
      });
      return;
    }

    try {
      const response = await fetchFromPubChem.mutateAsync({
        cid: pubchemId.trim(),
        name: ligandName.trim() || undefined,
      });

      setUploadedLigands(prev => [
        ...prev,
        {
          name: response.name || `PubChem CID ${pubchemId}`,
          pubchem_id: response.pubchem_id,
          smiles_string: response.smiles_string,
          source: 'pubchem',
        },
      ]);
      setShowFilters(true);
      setPubchemId('');
      setLigandName('');
    } catch (error) {
      console.error('PubChem fetch error:', error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to fetch ligand from PubChem',
      });
    }
  };

  const handleSmilesAdd = () => {
    if (!smilesString.trim() || !ligandName.trim()) {
      toast({
        variant: 'destructive',
        title: 'Missing Data',
        description: 'Both compound name and SMILES string are required',
      });
      return;
    }
    if (!isValidSmiles(smilesString.trim())) {
      toast({
        variant: 'destructive',
        title: 'Invalid SMILES',
        description: 'Invalid SMILES string format',
      });
      return;
    }

    setUploadedLigands(prev => [
      ...prev,
      {
        name: ligandName.trim(),
        smiles_string: smilesString.trim(),
        source: 'smiles',
      },
    ]);
    setShowFilters(true);
    setSmilesString('');
    setLigandName('');
    toast({
      title: 'Success',
      description: 'SMILES ligand added',
    });
  };

  const handleEditLigand = (index: number, updatedLigand: UploadedLigand) => {
    setUploadedLigands(prev => prev.map((ligand, i) => (i === index ? updatedLigand : ligand)));
    setEditingLigandIndex(null);
  };

  const handleRemoveLigand = (index: number) => {
    setUploadedLigands(prev => prev.filter((_, i) => i !== index));
  };

  const handleCreateAllLigands = async () => {
    if (uploadedLigands.length === 0) {
      toast({
        variant: 'destructive',
        title: 'No Ligands',
        description: 'Please upload or add ligands to create',
      });
      return;
    }

    for (const ligand of uploadedLigands) {
      try {
        await createLigand.mutateAsync({
          name: ligand.name,
          pubchem_id: ligand.pubchem_id,
          smiles_string: ligand.smiles_string,
          preparation_status: 'pending',
          preparation_settings: {},
        });
      } catch (error) {
        console.error('Error creating ligand:', error);
        toast({
          variant: 'destructive',
          title: 'Error',
          description: `Failed to create ligand: ${ligand.name}`,
        });
      }
    }
    setUploadedLigands([]);
    setShowFilters(false);
    setActiveTab('prepare');
  };

  const handleStartPreparation = () => {
    if (selectedLigands.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Please select ligands to prepare',
      });
      return;
    }

    processLigands.mutate({
      ligand_ids: selectedLigands,
      filters,
    });
  };

  const pendingLigands = ligands?.filter(l => l.preparation_status === 'pending') || [];
  const readyLigands = ligands?.filter(l => l.preparation_status === 'completed') || [];

  return (
    <div className="space-y-6">
      {/* Progress Indicator */}
      <Card className="border-0 bg-white/60 backdrop-blur-sm">
        <CardContent className="p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <div className={`flex items-center justify-center w-10 h-10 rounded-full ${
                uploadedLigands.length > 0 || pendingLigands.length > 0 ? 'bg-blue-600 text-white' : 'bg-gray-200'
              }`}>
                <Upload className="h-5 w-5" />
              </div>
              <div>
                <p className="font-medium">Upload Ligands</p>
                <p className="text-sm text-gray-500">{uploadedLigands.length} ready to create</p>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <div className={`flex items-center justify-center w-10 h-10 rounded-full ${
                showFilters ? 'bg-blue-600 text-white' : 'bg-gray-200'
              }`}>
                <Filter className="h-5 w-5" />
              </div>
              <div>
                <p className="font-medium">Apply Filters</p>
                <p className="text-sm text-gray-500">Optional molecular filters</p>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <div className={`flex items-center justify-center w-10 h-10 rounded-full ${
                pendingLigands.length > 0 ? 'bg-blue-600 text-white' : 'bg-gray-200'
              }`}>
                <Atom className="h-5 w-5" />
              </div>
              <div>
                <p className="font-medium">Prepare for Docking</p>
                <p className="text-sm text-gray-500">{readyLigands.length} ready</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center">
                <Atom className="h-5 w-5 mr-2 text-blue-600" />
                Ligand Preparation Workflow
              </CardTitle>
              <CardDescription>
                Upload multiple ligands, apply filters, and prepare for molecular docking
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="upload">Upload & Fetch</TabsTrigger>
                  <TabsTrigger value="prepare">Prepare</TabsTrigger>
                  <TabsTrigger value="results">Results</TabsTrigger>
                </TabsList>

                <TabsContent value="upload" className="space-y-6">
                  <div>
                    <h3 className="text-lg font-semibold mb-3">Bulk Upload from File</h3>
                    <Button variant="outline" className="mb-3">
                      <a href="/sample-ligands.csv" download>Download Sample CSV</a>
                    </Button>
                    <FileUploader 
                      acceptedTypes=".csv"
                      title="Upload Ligand Data"
                      description="CSV with columns: Name, PubChem_CID (optional), SMILES (optional)"
                      onFileUpload={handleFileUpload}
                    />
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-lg font-semibold">Fetch from PubChem</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <Label>Compound Name (Optional)</Label>
                        <Input 
                          value={ligandName}
                          onChange={(e) => setLigandName(e.target.value)}
                          placeholder="e.g., Aspirin"
                        />
                      </div>
                      <div>
                        <Label>PubChem CID</Label>
                        <Input 
                          value={pubchemId}
                          onChange={(e) => setPubchemId(e.target.value)}
                          placeholder="e.g., 2244"
                        />
                      </div>
                      <div className="flex items-end">
                        <Button 
                          onClick={handlePubChemFetch}
                          disabled={!pubchemId.trim() || fetchFromPubChem.isPending}
                          className="w-full"
                        >
                          {fetchFromPubChem.isPending ? (
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          ) : (
                            <Database className="h-4 w-4 mr-2" />
                          )}
                          Fetch
                        </Button>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-lg font-semibold">Add SMILES</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <Label>Compound Name</Label>
                        <Input 
                          value={ligandName}
                          onChange={(e) => setLigandName(e.target.value)}
                          placeholder="Required"
                        />
                      </div>
                      <div>
                        <Label>SMILES String</Label>
                        <Input 
                          value={smilesString}
                          onChange={(e) => setSmilesString(e.target.value)}
                          placeholder="e.g., CC(=O)OC1=CC=CC=C1C(=O)O"
                        />
                      </div>
                      <div className="flex items-end">
                        <Button 
                          onClick={handleSmilesAdd}
                          disabled={!smilesString.trim() || !ligandName.trim()}
                          className="w-full"
                        >
                          <Atom className="h-4 w-4 mr-2" />
                          Add
                        </Button>
                      </div>
                    </div>
                  </div>

                  {uploadedLigands.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-semibold">Ready to Create ({uploadedLigands.length})</h3>
                        <Button onClick={handleCreateAllLigands} disabled={createLigand.isPending}>
                          {createLigand.isPending ? (
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          ) : (
                            <CheckCircle className="h-4 w-4 mr-2" />
                          )}
                          Create All Ligands
                        </Button>
                      </div>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>PubChem CID</TableHead>
                            <TableHead>SMILES</TableHead>
                            <TableHead>Source</TableHead>
                            <TableHead>Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {uploadedLigands.map((ligand, index) => (
                            <TableRow key={index}>
                              <TableCell>
                                {editingLigandIndex === index ? (
                                  <Input
                                    value={ligand.name}
                                    onChange={(e) => handleEditLigand(index, { ...ligand, name: e.target.value })}
                                  />
                                ) : (
                                  ligand.name
                                )}
                              </TableCell>
                              <TableCell>
                                {editingLigandIndex === index ? (
                                  <Input
                                    value={ligand.pubchem_id || ''}
                                    onChange={(e) => handleEditLigand(index, { ...ligand, pubchem_id: e.target.value || undefined })}
                                  />
                                ) : (
                                  ligand.pubchem_id || '-'
                                )}
                              </TableCell>
                              <TableCell>
                                {editingLigandIndex === index ? (
                                  <Input
                                    value={ligand.smiles_string || ''}
                                    onChange={(e) => handleEditLigand(index, { ...ligand, smiles_string: e.target.value || undefined })}
                                  />
                                ) : (
                                  ligand.smiles_string || '-'
                                )}
                              </TableCell>
                              <TableCell>
                                <Badge variant="secondary">{ligand.source}</Badge>
                              </TableCell>
                              <TableCell>
                                {editingLigandIndex === index ? (
                                  <Button
                                    size="sm"
                                    onClick={() => setEditingLigandIndex(null)}
                                  >
                                    Save
                                  </Button>
                                ) : (
                                  <div className="flex space-x-1">
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => setEditingLigandIndex(index)}
                                    >
                                      <Edit className="h-4 w-4" />
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => handleRemoveLigand(index)}
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  </div>
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="prepare" className="space-y-4">
                  {pendingLigands.length > 0 ? (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-semibold">Select Ligands to Prepare</h3>
                        <Button
                          onClick={handleStartPreparation}
                          disabled={selectedLigands.length === 0 || processLigands.isPending}
                        >
                          {processLigands.isPending ? (
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          ) : (
                            <Play className="h-4 w-4 mr-2" />
                          )}
                          Start Preparation ({selectedLigands.length})
                        </Button>
                      </div>
                      {Object.values(filters).some(val => val) && (
                        <div className="bg-slate-50 p-3 rounded-lg">
                          <p className="text-sm font-medium">Applied Filters:</p>
                          <ul className="text-sm text-gray-500">
                            {filters.mw_min && <li>MW Min: {filters.mw_min}</li>}
                            {filters.mw_max && <li>MW Max: {filters.mw_max}</li>}
                            {filters.logp_min && <li>LogP Min: {filters.logp_min}</li>}
                            {filters.logp_max && <li>LogP Max: {filters.logp_max}</li>}
                            {filters.hbd_max && <li>HBD Max: {filters.hbd_max}</li>}
                            {filters.hba_max && <li>HBA Max: {filters.hba_max}</li>}
                            {filters.rotatable_bonds_max && <li>Rotatable Bonds Max: {filters.rotatable_bonds_max}</li>}
                            {filters.lipinski_compliant && <li>Lipinski Compliant: Yes</li>}
                          </ul>
                        </div>
                      )}
                      <div className="space-y-2 max-h-64 overflow-y-auto">
                        {pendingLigands.map((ligand) => (
                          <div key={ligand.id} className="flex items-center space-x-3 p-3 bg-gray-50 rounded-lg">
                            <input
                              type="checkbox"
                              checked={selectedLigands.includes(ligand.id)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedLigands(prev => [...prev, ligand.id]);
                                } else {
                                  setSelectedLigands(prev => prev.filter(id => id !== ligand.id));
                                }
                              }}
                              className="rounded"
                            />
                            <div className="flex-1">
                              <p className="font-medium">{ligand.name}</p>
                              <p className="text-sm text-gray-500">
                                {ligand.pubchem_id && `CID: ${ligand.pubchem_id}`}
                                {ligand.smiles_string && ` • SMILES available`}
                              </p>
                            </div>
                            <Badge variant="outline">Pending</Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-12">
                      <Atom className="h-16 w-16 text-gray-300 mx-auto mb-4" />
                      <h3 className="text-lg font-semibold text-gray-600 mb-2">No Ligands to Prepare</h3>
                      <p className="text-gray-500 mb-4">Upload or fetch ligands first</p>
                      <Button variant="outline" onClick={() => setActiveTab('upload')}>
                        <Upload className="h-4 w-4 mr-2" />
                        Upload Ligands
                      </Button>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="results">
                  <LigandTable />
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          {showFilters && (
            <MolecularFilters
              onFiltersChange={(newFilters) => setFilters(newFilters)}
              showApplyButton={activeTab === 'prepare'}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default LigandWorkflow;