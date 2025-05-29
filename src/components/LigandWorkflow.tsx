
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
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
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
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
  Download,
  AlertCircle,
  Calculator,
} from 'lucide-react';
import { useLigands, useCreateLigand, useFetchFromPubChem, useProcessLigands, useCalculateMolecularProperties, useDeleteLigand } from '@/hooks/useLigands';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import FileUploader from '@/components/FileUploader';
import MolecularFilters from '@/components/MolecularFilters';
import LigandVisualization from '@/components/LigandVisualization';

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
  const [selectedLigandForViz, setSelectedLigandForViz] = useState<any>(null);
  const [preparationSettings, setPreparationSettings] = useState({
    output_format: 'SDF',
    add_hydrogens: true,
    generate_3d: true,
    optimize_geometry: false,
    charge_method: 'gasteiger',
  });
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
  const [filteredLigandCount, setFilteredLigandCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 5;

  const { data: ligands, isLoading: ligandsLoading } = useLigands();
  const createLigand = useCreateLigand();
  const fetchFromPubChem = useFetchFromPubChem();
  const processLigands = useProcessLigands();
  const calculateProperties = useCalculateMolecularProperties();
  const deleteLigand = useDeleteLigand();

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

  // SMILES validation
  const isValidSmiles = (smiles: string): boolean => {
    const smilesRegex = /^[A-Za-z0-9@+\-\[\]\(\)\\\/=#]+$/;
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

            newLigands.push({
              name,
              pubchem_id: cid || undefined,
              smiles_string: smiles || undefined,
              source: 'file',
            });
          }

          setUploadedLigands(prev => [...prev, ...newLigands]);
          setShowFilters(true);
          setCurrentPage(1);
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
    setCurrentPage(1);
    toast({
      title: 'Success',
      description: `Fetched ligand: ${newLigand.name}`,
    });
  } catch (error: any) {
    console.error('Frontend fetch error for CID', pubchemId, ':', error.message);
    let description = 'Failed to fetch from PubChem';
    if (error.message.includes('not found in PubChem')) {
      description = `CID ${pubchemId} not found in PubChem`;
    } else if (error.message.includes('Missing CID')) {
      description = `Invalid data for CID ${pubchemId}. Please try again or use a different CID.`;
    } else if (error.message) {
      description = error.message;
    }
    toast({
      variant: 'destructive',
      title: 'Fetch Error',
      description,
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
    setCurrentPage(1);
    toast({
      title: 'Success',
      description: 'SMILES ligand added',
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
          preparation_settings: preparationSettings,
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

  // Handle calculate properties
  const handleCalculateProperties = () => {
    if (selectedLigands.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Please select ligands to calculate properties',
      });
      return;
    }

    calculateProperties.mutate(selectedLigands, {
      onSuccess: (data) => {
        toast({
          title: 'Success',
          description: `Calculated properties for ${data.results.length} ligands`,
        });
        if (data.errors.length > 0) {
          data.errors.forEach((error: any) => {
            toast({
              variant: 'destructive',
              title: 'Calculation Error',
              description: `Failed for ligand ${error.ligand_id}: ${error.error}`,
            });
          });
        }
      },
    });
  };

  // Handle apply filters
  const handleApplyFilters = () => {
    if (!ligands) return;

    let filtered = ligands.filter(ligand => ligand.preparation_status === 'pending');

    if (filters.mw_min && ligand.molecular_weight) {
      filtered = filtered.filter(ligand => (ligand.molecular_weight || 0) >= Number(filters.mw_min));
    }
    if (filters.mw_max && ligand.molecular_weight) {
      filtered = filtered.filter(ligand => (ligand.molecular_weight || 0) <= Number(filters.mw_max));
    }
    if (filters.logp_min && ligand.logp) {
      filtered = filtered.filter(ligand => (ligand.logp || 0) >= Number(filters.logp_min));
    }
    if (filters.logp_max && ligand.logp) {
      filtered = filtered.filter(ligand => (ligand.logp || 0) <= Number(filters.logp_max));
    }
    if (filters.hbd_max && ligand.hbd) {
      filtered = filtered.filter(ligand => (ligand.hbd || 0) <= Number(filters.hbd_max));
    }
    if (filters.hba_max && ligand.hba) {
      filtered = filtered.filter(ligand => (ligand.hba || 0) <= Number(filters.hba_max));
    }
    if (filters.rotatable_bonds_max && ligand.rotatable_bonds) {
      filtered = filtered.filter(ligand => (ligand.rotatable_bonds || 0) <= Number(filters.rotatable_bonds_max));
    }
    if (filters.lipinski_compliant) {
      filtered = filtered.filter(ligand => ligand.lipinski_compliant);
    }

    setFilteredLigandCount(filtered.length);
    toast({
      title: 'Filters Applied',
      description: `${filtered.length} ligands match the criteria`,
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
      { 
        ligand_ids: selectedLigands, 
        filters: Object.values(filters).some(val => val) ? filters : undefined,
        preparation_settings: preparationSettings
      },
      {
        onSuccess: (data) => {
          toast({
            title: 'Processing Started',
            description: `Preparing ${data.results.length} ligands`,
          });
          setSelectedLigands([]);
          setActiveTab('results');
        },
      }
    );
  };

  // Handle delete ligand
  const handleDeleteLigand = (ligandId: string) => {
    deleteLigand.mutate(ligandId, {
      onSuccess: () => {
        setSelectedLigands(prev => prev.filter(id => id !== ligandId));
        if (selectedLigandForViz?.id === ligandId) {
          setSelectedLigandForViz(null);
        }
      },
    });
  };

  // Pagination for uploaded ligands
  const paginatedLigands = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return uploadedLigands.slice(start, start + pageSize);
  }, [uploadedLigands, currentPage]);

  const totalPages = Math.ceil(uploadedLigands.length / pageSize);
  const pendingLigands = ligands?.filter(l => l.preparation_status === 'pending') || [];
  const processingLigands = ligands?.filter(l => l.preparation_status === 'processing') || [];
  const completedLigands = ligands?.filter(l => l.preparation_status === 'completed') || [];
  const failedLigands = ligands?.filter(l => l.preparation_status === 'failed') || [];

  return (
    <div className="space-y-6 p-4">
      {/* Progress Overview */}
      <Card className="border-0 bg-white/60 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="flex items-center">
            <Atom className="h-5 w-5 mr-2 text-blue-600" />
            Ligand Preparation Pipeline
          </CardTitle>
          <CardDescription>
            Upload → Filter → Calculate → Prepare → Ready for Docking
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-600">{uploadedLigands.length}</div>
              <div className="text-sm text-gray-500">Ready to Create</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-yellow-600">{pendingLigands.length}</div>
              <div className="text-sm text-gray-500">Pending</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-purple-600">{processingLigands.length}</div>
              <div className="text-sm text-gray-500">Processing</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-green-600">{completedLigands.length}</div>
              <div className="text-sm text-gray-500">Ready for Docking</div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardContent className="p-6">
              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList className="grid w-full grid-cols-4">
                  <TabsTrigger value="upload">Upload</TabsTrigger>
                  <TabsTrigger value="prepare">Prepare</TabsTrigger>
                  <TabsTrigger value="results">Results</TabsTrigger>
                  <TabsTrigger value="visualization">3D View</TabsTrigger>
                </TabsList>

                <TabsContent value="upload" className="space-y-6 mt-6">
                  {/* Bulk Upload */}
                  <div>
                    <h3 className="text-lg font-semibold mb-3">Bulk Upload from File</h3>
                    <FileUploader
                      acceptedTypes=".csv"
                      title="Upload Ligand Data"
                      description="CSV with columns: Name, PubChem_CID (optional), SMILES (optional)"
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

                  {/* PubChem Fetch */}
                  <div className="space-y-3">
                    <h3 className="text-lg font-semibold">Fetch from PubChem</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <Input
                        value={ligandName}
                        onChange={(e) => setLigandName(e.target.value)}
                        placeholder="Compound Name (Optional)"
                        disabled={fetchFromPubChem.isPending}
                      />
                      <Input
                        value={pubchemId}
                        onChange={(e) => setPubchemId(e.target.value)}
                        placeholder="PubChem CID (e.g., 2244)"
                        disabled={fetchFromPubChem.isPending}
                      />
                      <Button
                        onClick={handlePubChemFetch}
                        disabled={fetchFromPubChem.isPending || !pubchemId.trim()}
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

                  {/* SMILES Input */}
                  <div className="space-y-3">
                    <h3 className="text-lg font-semibold">Add SMILES</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <Input
                        value={ligandName}
                        onChange={(e) => setLigandName(e.target.value)}
                        placeholder="Compound Name (Required)"
                      />
                      <Input
                        value={smilesString}
                        onChange={(e) => setSmilesString(e.target.value)}
                        placeholder="SMILES String"
                      />
                      <Button
                        onClick={handleSmilesAdd}
                        disabled={!smilesString.trim() || !ligandName.trim()}
                      >
                        <Atom className="h-4 w-4 mr-2" />
                        Add
                      </Button>
                    </div>
                  </div>

                  {/* Uploaded Ligands Table */}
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
                            onClick={() => {
                              setUploadedLigands([]);
                              setShowFilters(false);
                            }}
                          >
                            <Trash2 className="h-4 w-4 mr-2" />
                            Clear All
                          </Button>
                          <Button
                            onClick={handleCreateAllLigands}
                            disabled={createLigand.isPending}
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

                      <div className="overflow-x-auto">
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
                            {paginatedLigands.map((ligand, idx) => (
                              <TableRow key={idx}>
                                <TableCell>{ligand.name}</TableCell>
                                <TableCell>{ligand.pubchem_id || '-'}</TableCell>
                                <TableCell className="max-w-xs truncate">
                                  {ligand.smiles_string || '-'}
                                </TableCell>
                                <TableCell>
                                  <Badge variant="secondary">{ligand.source}</Badge>
                                </TableCell>
                                <TableCell>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => setUploadedLigands(prev => 
                                      prev.filter((_, i) => i !== (currentPage - 1) * pageSize + idx)
                                    )}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>

                      {/* Pagination */}
                      {uploadedLigands.length > pageSize && (
                        <div className="flex items-center justify-between">
                          <div className="text-sm text-muted-foreground">
                            Showing {Math.min((currentPage - 1) * pageSize + 1, uploadedLigands.length)}-
                            {Math.min(currentPage * pageSize, uploadedLigands.length)} of {uploadedLigands.length}
                          </div>
                          <div className="flex space-x-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setCurrentPage(p => p - 1)}
                              disabled={currentPage === 1}
                            >
                              Previous
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setCurrentPage(p => p + 1)}
                              disabled={currentPage === totalPages}
                            >
                              Next
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="prepare" className="space-y-6 mt-6">
                  {pendingLigands.length > 0 ? (
                    <div className="space-y-4">
                      {/* Preparation Settings */}
                      <Card className="p-4">
                        <h3 className="text-lg font-semibold mb-3">Preparation Settings</h3>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <Label>Output Format</Label>
                            <Select
                              value={preparationSettings.output_format}
                              onValueChange={(value) => setPreparationSettings(prev => ({ ...prev, output_format: value }))}
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="SDF">SDF</SelectItem>
                                <SelectItem value="MOL2">MOL2</SelectItem>
                                <SelectItem value="PDBQT">PDBQT</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label>Charge Method</Label>
                            <Select
                              value={preparationSettings.charge_method}
                              onValueChange={(value) => setPreparationSettings(prev => ({ ...prev, charge_method: value }))}
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="gasteiger">Gasteiger</SelectItem>
                                <SelectItem value="mmff94">MMFF94</SelectItem>
                                <SelectItem value="am1">AM1</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        <div className="flex space-x-4 mt-4">
                          <Checkbox
                            id="add-hydrogens"
                            checked={preparationSettings.add_hydrogens}
                            onCheckedChange={(checked) => 
                              setPreparationSettings(prev => ({ ...prev, add_hydrogens: checked as boolean }))
                            }
                          />
                          <Label htmlFor="add-hydrogens">Add Hydrogens</Label>
                          <Checkbox
                            id="generate-3d"
                            checked={preparationSettings.generate_3d}
                            onCheckedChange={(checked) => 
                              setPreparationSettings(prev => ({ ...prev, generate_3d: checked as boolean }))
                            }
                          />
                          <Label htmlFor="generate-3d">Generate 3D</Label>
                          <Checkbox
                            id="optimize-geometry"
                            checked={preparationSettings.optimize_geometry}
                            onCheckedChange={(checked) => 
                              setPreparationSettings(prev => ({ ...prev, optimize_geometry: checked as boolean }))
                            }
                          />
                          <Label htmlFor="optimize-geometry">Optimize Geometry</Label>
                        </div>
                      </Card>

                      {/* Actions */}
                      <div className="flex items-center justify-between">
                        <div className="space-x-2">
                          <Button
                            onClick={handleCalculateProperties}
                            disabled={selectedLigands.length === 0 || calculateProperties.isPending}
                            variant="outline"
                          >
                            {calculateProperties.isPending ? (
                              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            ) : (
                              <Calculator className="h-4 w-4 mr-2" />
                            )}
                            Calculate Properties ({selectedLigands.length})
                          </Button>
                        </div>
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

                      {/* Ligand Selection */}
                      <div className="space-y-2 max-h-64 overflow-y-auto">
                        <div className="flex items-center space-x-2 mb-2">
                          <Checkbox
                            checked={selectedLigands.length === pendingLigands.length}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedLigands(pendingLigands.map(l => l.id));
                              } else {
                                setSelectedLigands([]);
                              }
                            }}
                          />
                          <Label>Select All ({pendingLigands.length})</Label>
                        </div>
                        {pendingLigands.map((ligand) => (
                          <div
                            key={ligand.id}
                            className="flex items-center space-x-3 p-3 bg-gray-50 rounded-md"
                          >
                            <Checkbox
                              checked={selectedLigands.includes(ligand.id)}
                              onCheckedChange={(checked) => {
                                if (checked) {
                                  setSelectedLigands(prev => [...prev, ligand.id]);
                                } else {
                                  setSelectedLigands(prev => prev.filter(id => id !== ligand.id));
                                }
                              }}
                            />
                            <div className="flex-1">
                              <p className="text-sm font-medium">{ligand.name}</p>
                              <div className="flex space-x-4 text-xs text-gray-500">
                                {ligand.pubchem_id && <span>CID: {ligand.pubchem_id}</span>}
                                {ligand.molecular_weight && <span>MW: {ligand.molecular_weight}</span>}
                                {ligand.logp !== null && <span>LogP: {ligand.logp}</span>}
                                {ligand.lipinski_compliant !== null && (
                                  <span className={ligand.lipinski_compliant ? 'text-green-600' : 'text-red-600'}>
                                    {ligand.lipinski_compliant ? 'Lipinski ✓' : 'Lipinski ✗'}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex space-x-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setSelectedLigandForViz(ligand)}
                              >
                                <Atom className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleDeleteLigand(ligand.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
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
                      <p className="text-gray-500 mb-4">
                        Upload or fetch ligands first
                      </p>
                      <Button variant="outline" onClick={() => setActiveTab('upload')}>
                        <Upload className="h-4 w-4 mr-2" />
                        Upload Ligands
                      </Button>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="results" className="mt-6">
                  <div className="space-y-4">
                    {/* Status Summary */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <Card className="p-4 text-center">
                        <div className="text-2xl font-bold text-yellow-600">{pendingLigands.length}</div>
                        <div className="text-sm text-gray-500">Pending</div>
                      </Card>
                      <Card className="p-4 text-center">
                        <div className="text-2xl font-bold text-blue-600">{processingLigands.length}</div>
                        <div className="text-sm text-gray-500">Processing</div>
                      </Card>
                      <Card className="p-4 text-center">
                        <div className="text-2xl font-bold text-green-600">{completedLigands.length}</div>
                        <div className="text-sm text-gray-500">Completed</div>
                      </Card>
                      <Card className="p-4 text-center">
                        <div className="text-2xl font-bold text-red-600">{failedLigands.length}</div>
                        <div className="text-sm text-gray-500">Failed</div>
                      </Card>
                    </div>

                    {/* Ligands Table */}
                    {ligands && ligands.length > 0 ? (
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Name</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead>MW</TableHead>
                              <TableHead>LogP</TableHead>
                              <TableHead>Lipinski</TableHead>
                              <TableHead>Actions</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {ligands.map((ligand) => (
                              <TableRow key={ligand.id}>
                                <TableCell>{ligand.name}</TableCell>
                                <TableCell>
                                  <Badge 
                                    variant={
                                      ligand.preparation_status === 'completed' ? 'default' :
                                      ligand.preparation_status === 'processing' ? 'secondary' :
                                      ligand.preparation_status === 'failed' ? 'destructive' : 'outline'
                                    }
                                  >
                                    {ligand.preparation_status}
                                  </Badge>
                                </TableCell>
                                <TableCell>{ligand.molecular_weight || '-'}</TableCell>
                                <TableCell>{ligand.logp || '-'}</TableCell>
                                <TableCell>
                                  {ligand.lipinski_compliant !== null ? (
                                    <Badge variant={ligand.lipinski_compliant ? 'default' : 'destructive'}>
                                      {ligand.lipinski_compliant ? 'Yes' : 'No'}
                                    </Badge>
                                  ) : '-'}
                                </TableCell>
                                <TableCell>
                                  <div className="flex space-x-1">
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => setSelectedLigandForViz(ligand)}
                                    >
                                      <Atom className="h-4 w-4" />
                                    </Button>
                                    {ligand.structure_file_path && (
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => window.open(`/api/ligands/files/${ligand.structure_file_path}`, '_blank')}
                                      >
                                        <Download className="h-4 w-4" />
                                      </Button>
                                    )}
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => handleDeleteLigand(ligand.id)}
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  </div>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    ) : (
                      <div className="text-center py-6">
                        <AlertCircle className="h-16 w-16 text-gray-300 mx-auto mb-4" />
                        <h3 className="text-lg font-medium text-gray-600 mb-2">
                          No Ligands Found
                        </h3>
                        <p className="text-gray-500 mb-4">
                          Start by uploading some ligands
                        </p>
                        <Button variant="outline" onClick={() => setActiveTab('upload')}>
                          <Upload className="h-4 w-4 mr-2" />
                          Upload Ligands
                        </Button>
                      </div>
                    )}
                  </div>
                </TabsContent>

                <TabsContent value="visualization" className="mt-6">
                  <LigandVisualization
                    ligandId={selectedLigandForViz?.id}
                    smilesString={selectedLigandForViz?.smiles_string}
                    molecularFormula={selectedLigandForViz?.molecular_formula}
                    structureFilePath={selectedLigandForViz?.structure_file_path}
                  />
                  {selectedLigandForViz && (
                    <Card className="mt-4 p-4">
                      <h3 className="font-semibold mb-2">{selectedLigandForViz.name}</h3>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                        <div>
                          <span className="font-medium">MW:</span> {selectedLigandForViz.molecular_weight || 'N/A'}
                        </div>
                        <div>
                          <span className="font-medium">LogP:</span> {selectedLigandForViz.logp || 'N/A'}
                        </div>
                        <div>
                          <span className="font-medium">HBD:</span> {selectedLigandForViz.hbd || 'N/A'}
                        </div>
                        <div>
                          <span className="font-medium">HBA:</span> {selectedLigandForViz.hba || 'N/A'}
                        </div>
                      </div>
                    </Card>
                  )}
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>

        {/* Sidebar with Filters - Only show when filters should be visible */}
        <div className="space-y-4">
          {(showFilters || (activeTab === 'prepare' && pendingLigands.length > 0)) && (
            <Card className="border-0 bg-white/60 backdrop-blur-sm">
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Filter className="h-5 w-5 mr-2 text-purple-600" />
                  Molecular Filters
                </CardTitle>
                <CardDescription>
                  Filter ligands by molecular properties
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>MW Min</Label>
                    <Input
                      type="number"
                      value={filters.mw_min}
                      onChange={(e) => setFilters(prev => ({ ...prev, mw_min: e.target.value }))}
                      placeholder="0"
                    />
                  </div>
                  <div>
                    <Label>MW Max</Label>
                    <Input
                      type="number"
                      value={filters.mw_max}
                      onChange={(e) => setFilters(prev => ({ ...prev, mw_max: e.target.value }))}
                      placeholder="500"
                    />
                  </div>
                  <div>
                    <Label>LogP Min</Label>
                    <Input
                      type="number"
                      value={filters.logp_min}
                      onChange={(e) => setFilters(prev => ({ ...prev, logp_min: e.target.value }))}
                      placeholder="-2"
                    />
                  </div>
                  <div>
                    <Label>LogP Max</Label>
                    <Input
                      type="number"
                      value={filters.logp_max}
                      onChange={(e) => setFilters(prev => ({ ...prev, logp_max: e.target.value }))}
                      placeholder="5"
                    />
                  </div>
                  <div>
                    <Label>HBD Max</Label>
                    <Input
                      type="number"
                      value={filters.hbd_max}
                      onChange={(e) => setFilters(prev => ({ ...prev, hbd_max: e.target.value }))}
                      placeholder="5"
                    />
                  </div>
                  <div>
                    <Label>HBA Max</Label>
                    <Input
                      type="number"
                      value={filters.hba_max}
                      onChange={(e) => setFilters(prev => ({ ...prev, hba_max: e.target.value }))}
                      placeholder="10"
                    />
                  </div>
                </div>
                <div>
                  <Label>Rotatable Bonds Max</Label>
                  <Input
                    type="number"
                    value={filters.rotatable_bonds_max}
                    onChange={(e) => setFilters(prev => ({ ...prev, rotatable_bonds_max: e.target.value }))}
                    placeholder="10"
                  />
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="lipinski"
                    checked={filters.lipinski_compliant}
                    onCheckedChange={(checked) => setFilters(prev => ({ ...prev, lipinski_compliant: checked as boolean }))}
                  />
                  <Label htmlFor="lipinski">Lipinski Compliant Only</Label>
                </div>
                <Button 
                  onClick={handleApplyFilters}
                  className="w-full"
                  disabled={!ligands || ligands.length === 0}
                >
                  <Filter className="h-4 w-4 mr-2" />
                  Apply Filters
                </Button>
                {filteredLigandCount > 0 && (
                  <div className="text-sm text-center text-gray-600">
                    {filteredLigandCount} ligands match criteria
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};

export default LigandWorkflow;
