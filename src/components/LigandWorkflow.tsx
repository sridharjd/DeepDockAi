import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import  io  from 'socket.io-client';
import Papa from 'papaparse';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox'; // Added import
import {
  Upload,
  Database,
  Filter,
  Atom,
  CheckCircle,
  Play,
  Loader2,
  Trash2,
  Edit,
  X,
} from 'lucide-react';
import { useLigands, useCreateLigand, useFetchFromPubChem, useProcessLigands } from '@/hooks/useLigands';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import FileUploader from '@/components/FileUploader';
import MolecularFilters from '@/components/MolecularFilters';
import LigandTable from '@/components/LigandTable';

interface UploadedLigand {
  name: string;
  pubchem_id?: string;
  smiles_string?: string;
  source: 'file' | 'pubchem' | 'smiles';
}

const LigandWorkflow = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState('upload');
  const [uploadedLigands, setUploadedLigands] = useState<UploadedLigand[]>([]);
  const [pubchemId, setPubchemId] = useState('');
  const [smilesString, setSmilesString] = useState('');
  const [ligandName, setLigandName] = useState('');
  const [selectedLigands, setSelectedLigands] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [editingLigandIndex, setEditingLigandIndex] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<UploadedLigand | null>(null);
  const [isUploading, setIsUploading] = useState(false);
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
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 5;

  const { data: ligands, isLoading: ligandsLoading } = useLigands();
  const createLigand = useCreateLigand();
  const fetchFromPubChem = useFetchFromPubChem();
  const processLigands = useProcessLigands();

  // Socket.IO for real-time updates
  useEffect(() => {
    if (!user) return;

    const socket = io(import.meta.env.VITE_API_URL || 'http://localhost:5000', {
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      socket.emit('join', user.id);
    });

    socket.on('ligandStatusUpdate', ({ ligand_id, status }) => {
      queryClient.invalidateQueries({ queryKey: ['ligands', user?.id] });
      toast({
        title: `Ligand ${ligand_id}`,
        description: `Status updated to ${status}`,
      });
    });

    return () => {
      socket.disconnect();
    };
  }, [queryClient, user, toast]);

  // SMILES validation (basic, could integrate RDKit.js for advanced validation)
  const isValidSmiles = (smiles: string): boolean => {
    const smilesRegex = /^[A-Za-z0-9@+\-\[\]\(\)\\\/=]+$/;
    return smilesRegex.test(smiles);
  };

  // Handle file upload with papaparse
  const handleFileUpload = useCallback(
    (file: File) => {
      setIsUploading(true);
      Papa.parse(file, {
        complete: (result) => {
          const data = result.data as string[][];
          if (data.length < 2) {
            toast({
              variant: 'destructive',
              title: 'Invalid CSV',
              description: 'CSV must have at least one data row',
            });
            setIsUploading(false);
            return;
          }

          const headers = data[0].map(h => h.trim().toLowerCase());
          const nameIndex = headers.indexOf('name');
          const cidIndex = headers.indexOf('pubchem_cid');
          const smilesIndex = headers.indexOf('smiles');

          if (nameIndex === -1) {
            toast({
              variant: 'destructive',
              title: 'Invalid CSV',
              description: 'CSV must include a "name" column',
            });
            setIsUploading(false);
            return;
          }

          const newLigands: UploadedLigand[] = [];
          for (let i = 1; i < data.length; i++) {
            const row = data[i];
            const name = row[nameIndex]?.trim();
            const cid = row[cidIndex]?.trim();
            const smiles = row[smilesIndex]?.trim();

            if (!name) continue;
            if (smiles && !isValidSmiles(smiles)) {
              toast({
                variant: 'destructive',
                title: 'Invalid SMILES',
                description: `Invalid SMILES in row ${i + 1}`,
              });
              continue;
            }
            if (cid && !/^\d+$/.test(cid)) {
              toast({
                variant: 'destructive',
                title: 'Invalid CID',
                description: `Invalid PubChem CID in row ${i + 1}`,
              });
              continue;
            }

            newLigands.push({
              name,
              pubchem_id: cid || undefined,
              smiles_string: smiles || undefined,
              source: 'file',
            });
          }

          setUploadedLigands(prev => [...prev, ...newLigands]);
          setShowFilters(true);
          setCurrentPage(1); // Reset to first page
          toast({
            title: 'Success',
            description: `Uploaded ${newLigands.length} valid ligands`,
          });
          setIsUploading(false);
        },
        error: (error) => {
          toast({
            variant: 'destructive',
            title: 'CSV Parse Error',
            description: error.message,
          });
          setIsUploading(false);
        },
        header: false,
        skipEmptyLines: true,
      });
    },
    [toast]
  );

  // Handle PubChem fetch
  const handlePubChemFetch = async () => {
    if (!pubchemId.trim() || !/^\d+$/.test(pubchemId.trim())) {
      toast({
        variant: 'destructive',
        title: 'Invalid CID',
        description: 'PubChem CID must be a number',
        action: <Button variant="outline" onClick={handlePubChemFetch}>Retry</Button>,
      });
      return;
    }

    try {
      const response = await fetchFromPubChem.mutateAsync({
        cid: pubchemId.trim(),
        name: ligandName.trim() || undefined,
      });

      const newLigand: UploadedLigand = {
        name: response.name || `PubChem CID ${pubchemId}`,
        pubchem_id: response.pubchem_id,
        smiles_string: response.smiles_string,
        source: 'pubchem',
      };
      setUploadedLigands(prev => [...prev, newLigand]);
      setShowFilters(true);
      setPubchemId('');
      setLigandName('');
      setCurrentPage(1); // Reset to first page
      toast({
        title: 'Success',
        description: `Fetched ligand: ${newLigand.name}`,
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Fetch Error',
        description: error.message || 'Failed to fetch from PubChem',
        action: <Button variant="outline" onClick={handlePubChemFetch}>Retry</Button>,
      });
    }
  };

  // Handle SMILES add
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

    const newLigand: UploadedLigand = {
      name: ligandName.trim(),
      smiles_string: smilesString.trim(),
      source: 'smiles',
    };
    setUploadedLigands(prev => [...prev, newLigand]);
    setShowFilters(true);
    setSmilesString('');
    setLigandName('');
    setCurrentPage(1); // Reset to first page
    toast({
      title: 'Success',
      description: 'SMILES ligand added',
    });
  };

  // Handle edit ligand
  const handleEditStart = (index: number, ligand: UploadedLigand) => {
    setEditingLigandIndex(index);
    setEditForm({ ...ligand });
  };

  const handleEditChange = (field: keyof UploadedLigand, value: string) => {
    setEditForm(prev => (prev ? { ...prev, [field]: value || undefined } : null));
  };

  const handleEditSave = () => {
    if (editingLigandIndex === null || !editForm) return;
    if (!editForm.name) {
      toast({
        variant: 'destructive',
        title: 'Invalid Input',
        description: 'Ligand name is required',
      });
      return;
    }
    if (editForm.smiles_string && !isValidSmiles(editForm.smiles_string)) {
      toast({
        variant: 'destructive',
        title: 'Invalid SMILES',
        description: 'Invalid SMILES string format',
      });
      return;
    }
    if (editForm.pubchem_id && !/^\d+$/.test(editForm.pubchem_id)) {
      toast({
        variant: 'destructive',
        title: 'Invalid CID',
        description: 'PubChem CID must be a number',
      });
      return;
    }

    setUploadedLigands(prev =>
      prev.map((ligand, i) => (i === editingLigandIndex ? editForm : ligand))
    );
    setEditingLigandIndex(null);
    setEditForm(null);
    toast({
      title: 'Success',
      description: 'Ligand updated',
    });
  };

  const handleEditCancel = () => {
    setEditingLigandIndex(null);
    setEditForm(null);
  };

  const handleRemoveLigand = (index: number) => {
    setUploadedLigands(prev => prev.filter((_, i) => i !== index));
    toast({
      title: 'Success',
      description: 'Ligand removed',
    });
  };

  const handleRemoveAllLigands = () => {
    setUploadedLigands([]);
    setShowFilters(false);
    toast({
      title: 'Success',
      description: 'All uploaded ligands removed',
    });
  };

  // Handle create all ligands
  const handleCreateAllLigands = async () => {
    if (uploadedLigands.length === 0) {
      toast({
        variant: 'destructive',
        title: 'No Ligands',
        description: 'Please upload or add ligands to create',
      });
      return;
    }

    let successCount = 0;
    for (const ligand of uploadedLigands) {
      try {
        await createLigand.mutateAsync({
          name: ligand.name,
          pubchem_id: ligand.pubchem_id,
          smiles_string: ligand.smiles_string,
          preparation_status: 'pending',
          preparation_settings: {},
        });
        successCount++;
      } catch (error: any) {
        toast({
          variant: 'destructive',
          title: 'Error',
          description: `Failed to create ligand: ${ligand.name} (${error.message})`,
        });
      }
    }
    setUploadedLigands([]);
    setShowFilters(false);
    setActiveTab('prepare');
    toast({
      title: 'Success',
      description: `Created ${successCount} ligands`,
    });
  };

  // Handle start preparation
  const handleStartPreparation = () => {
    if (selectedLigands.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Please select ligands to prepare',
      });
      return;
    }

    processLigands.mutate(
      { ligand_ids: selectedLigands, filters },
      {
        onSuccess: () => {
          toast({
            title: 'Processing Started',
            description: `Preparing ${selectedLigands.length} ligands`,
          });
          setSelectedLigands([]);
        },
        onError: (error: any) => {
          toast({
            variant: 'destructive',
            title: 'Processing Error',
            description: error.message || 'Failed to process ligands',
          });
        },
      }
    );
  };

  // Pagination for uploaded ligands
  const paginatedLigands = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return uploadedLigands.slice(start, start + pageSize);
  }, [uploadedLigands, currentPage]);
  const totalPages = Math.ceil(uploadedLigands.length / pageSize);

  const pendingLigands = ligands?.filter(l => l.preparation_status === 'pending') || [];
  const readyLigands = ligands?.filter(l => l.preparation_status === 'completed') || [];

  return (
    <div className="space-y-6 p-4">
      {/* Progress Indicator */}
      <Card className="border-0 bg-white/60 backdrop-blur-sm">
        <CardContent className="p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <div
                className={`flex items-center justify-center w-10 h-10 rounded-full ${
                  uploadedLigands.length > 0 || pendingLigands.length > 0
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-200'
                }`}
              >
                <Upload className="h-5 w-5" />
              </div>
              <div>
                <p className="font-medium">Upload Ligands</p>
                <p className="text-sm text-gray-500">
                  {uploadedLigands.length} ready to create
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <div
                className={`flex items-center justify-center w-10 h-10 rounded-full ${
                  showFilters ? 'bg-blue-600 text-white' : 'bg-gray-200'
                }`}
              >
                <Filter className="h-5 w-5" />
              </div>
              <div>
                <p className="font-medium">Apply Filters</p>
                <p className="text-sm text-gray-500">Optional molecular filters</p>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <div
                className={`flex items-center justify-center w-10 h-10 rounded-full ${
                  pendingLigands.length > 0 ? 'bg-blue-600 text-white' : 'bg-gray-200'
                }`}
              >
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
                      acceptedTypes=".csv,.sdf,.mol2"
                      title="Upload Ligand Data"
                      description="CSV with columns: Name, PubChem_CID (optional), SMILES (optional). Also supports SDF/MOL2."
                      onFileUpload={handleFileUpload}
                      disabled={isUploading}
                    />
                    {isUploading && (
                      <div className="flex items-center space-x-2 mt-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Processing file...</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-lg font-semibold">Fetch from PubChem</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <Label htmlFor="pubchem-name">Compound Name (Optional)</Label>
                        <Input
                          id="pubchem-name"
                          value={ligandName}
                          onChange={(e) => setLigandName(e.target.value)}
                          placeholder="e.g., Aspirin"
                          disabled={fetchFromPubChem.isPending}
                          aria-describedby="pubchem-name-desc"
                        />
                        <p id="pubchem-name-desc" className="text-xs text-muted-foreground">
                          Optional name for the compound
                        </p>
                      </div>
                      <div>
                        <Label htmlFor="pubchem-cid">PubChem CID</Label>
                        <Input
                          id="pubchem-cid"
                          value={pubchemId}
                          onChange={(e) => setPubchemId(e.target.value)}
                          placeholder="e.g., 2244"
                          disabled={fetchFromPubChem.isPending}
                          aria-describedby="pubchem-cid-desc"
                        />
                        <p id="pubchem-cid-desc" className="text-xs text-muted-foreground">
                          Numeric PubChem CID
                        </p>
                      </div>
                      <div className="flex items-end">
                        <Button
                          onClick={handlePubChemFetch}
                          disabled={fetchFromPubChem.isPending || !pubchemId.trim()}
                          className="w-full"
                          aria-label="Fetch ligand from PubChem"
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
                        <Label htmlFor="smiles-name">Compound Name</Label>
                        <Input
                          id="smiles-name"
                          value={ligandName}
                          onChange={(e) => setLigandName(e.target.value)}
                          placeholder="Required"
                          aria-describedby="smiles-name-desc"
                        />
                        <p id="smiles-name-desc" className="text-xs text-muted-foreground">
                          Required name for the compound
                        </p>
                      </div>
                      <div>
                        <Label htmlFor="smiles-string">SMILES String</Label>
                        <Input
                          id="smiles-string"
                          value={smilesString}
                          onChange={(e) => setSmilesString(e.target.value)}
                          placeholder="e.g., CC(=O)OC1=CC=CC=C1C(=O)O"
                          aria-describedby="smiles-string-desc"
                        />
                        <p id="smiles-string-desc" className="text-xs text-muted-foreground">
                          SMILES notation for the molecule
                        </p>
                      </div>
                      <div className="flex items-end">
                        <Button
                          onClick={handleSmilesAdd}
                          disabled={!smilesString.trim() || !ligandName.trim()}
                          className="w-full"
                          aria-label="Add SMILES ligand"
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
                        <h3 className="text-lg font-semibold">
                          Ready to Create ({uploadedLigands.length})
                        </h3>
                        <div className="space-x-2">
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={handleRemoveAllLigands}
                            aria-label="Remove all uploaded ligands"
                          >
                            <Trash2 className="h-4 w-4 mr-2" />
                            Remove All
                          </Button>
                          <Button
                            onClick={handleCreateAllLigands}
                            disabled={createLigand.isPending}
                            aria-label="Create all ligands"
                          >
                            {createLigand.isPending ? (
                              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            ) : (
                              <CheckCircle className="h-4 w-4 mr-2" />
                            )}
                            Create All Ligands
                          </Button>
                        </div>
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
                          {paginatedLigands.map((ligand, idx) => {
                            const index = (currentPage - 1) * pageSize + idx;
                            return (
                              <TableRow key={index}>
                                <TableCell>
                                  {editingLigandIndex === index ? (
                                    <Input
                                      value={editForm?.name || ''}
                                      onChange={(e) =>
                                        handleEditChange('name', e.target.value)
                                      }
                                      aria-label="Edit ligand name"
                                    />
                                  ) : (
                                    ligand.name
                                  )}
                                </TableCell>
                                <TableCell>
                                  {editingLigandIndex === index ? (
                                    <Input
                                      value={editForm?.pubchem_id || ''}
                                      onChange={(e) =>
                                        handleEditChange('pubchem_id', e.target.value)
                                      }
                                      aria-label="Edit PubChem CID"
                                    />
                                  ) : (
                                    ligand.pubchem_id || '-'
                                  )}
                                </TableCell>
                                <TableCell>
                                  {editingLigandIndex === index ? (
                                    <Input
                                      value={editForm?.smiles_string || ''}
                                      onChange={(e) =>
                                        handleEditChange('smiles_string', e.target.value)
                                      }
                                      aria-label="Edit SMILES string"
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
                                    <div className="flex space-x-1">
                                      <Button
                                        size="sm"
                                        onClick={handleEditSave}
                                        aria-label="Save ligand edits"
                                      >
                                        Save
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={handleEditCancel}
                                        aria-label="Cancel ligand edits"
                                      >
                                        <X className="h-4 w-4" />
                                      </Button>
                                    </div>
                                  ) : (
                                    <div className="flex space-x-1">
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => handleEditStart(index, ligand)}
                                        aria-label={`Edit ligand ${ligand.name}`}
                                      >
                                        <Edit className="h-4 w-4" />
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => handleRemoveLigand(index)}
                                        aria-label={`Remove ligand ${ligand.name}`}
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </Button>
                                    </div>
                                  )}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                      {/* Pagination Controls */}
                      {uploadedLigands.length > pageSize && (
                        <div className="flex items-center justify-between mt-2">
                          <div className="text-sm text-muted-foreground">
                            Showing{' '}
                            {Math.min((currentPage - 1) * pageSize + 1, uploadedLigands.length)}-
                            {Math.min(currentPage * pageSize, uploadedLigands.length)} of{' '}
                            {uploadedLigands.length} ligands
                          </div>
                          <div className="flex space-x-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setCurrentPage(p => p - 1)}
                              disabled={currentPage === 1}
                              aria-label="Previous page"
                            >
                              Previous
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setCurrentPage(p => p + 1)}
                              disabled={currentPage === totalPages}
                              aria-label="Next page"
                            >
                              Next
                            </Button>
                          </div>
                        </div>
                      )}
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
                          aria-label={`Start preparation for ${selectedLigands.length} ligands`}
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
                            {filters.rotatable_bonds_max && (
                              <li>Rotatable Bonds Max: {filters.rotatable_bonds_max}</li>
                            )}
                            {filters.lipinski_compliant && <li>Lipinski Compliant: Yes</li>}
                          </ul>
                        </div>
                      )}
                      <div className="space-y-2 max-h-64 overflow-y-auto">
                        {pendingLigands.map((ligand) => (
                          <div
                            key={ligand.id}
                            className="flex items-center space-x-3 p-2 bg-gray-50 rounded-md"
                          >
                            <Checkbox
                              id={`ligand-${ligand.id}`}
                              checked={selectedLigands.includes(ligand.id)}
                              onCheckedChange={(checked) => {
                                if (checked) {
                                  setSelectedLigands(prev => [...prev, ligand.id]);
                                } else {
                                  setSelectedLigands(prev => prev.filter(id => id !== ligand.id));
                                }
                              }}
                              aria-label={`Select ligand ${ligand.name}`}
                            />
                            <div className="flex-1">
                              <p className="text-sm font-medium">{ligand.name}</p>
                              <p className="text-xs text-gray-500">
                                {ligand.pubchem_id && `CID: ${ligand.pubchem_id}`}
                                {ligand.smiles_string && ` — SMILES Available`}
                              </p>
                            </div>
                            <Badge variant="outline">Pending</Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-6">
                      <Atom className="h-16 w-16 text-gray-300 mx-auto mb-4" />
                      <h3 className="text-lg font-medium text-gray-600 mb-2">
                        No Ligands to Prepare
                      </h3>
                      <p className="text-gray-500 mb-4 text-sm">
                        Upload or fetch ligands first
                      </p>
                      <Button
                        variant="outline"
                        onClick={() => setActiveTab('upload')}
                        aria-label="Go to Upload Ligands"
                      >
                        <Upload className="h-4 w-4 mr-2" />
                        Upload Ligands
                      </Button>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="results">
                  <LigandTable
                    ligands={ligands || []}
                    isLoading={ligandsLoading}
                    selectedLigandIds={selectedLigands}
                    onSelectionChange={setSelectedLigands}
                  />
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <MolecularFilters
            onFiltersChange={(newFilters) => setFilters(newFilters)}
            showApplyButton={activeTab === 'prepare'}
          />
        </div>
      </div>
    </div>
  );
};

export default LigandWorkflow;