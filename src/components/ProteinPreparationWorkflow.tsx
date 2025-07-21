import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { useProteins, useCreateProtein, useUpdateProtein, useDeleteProtein } from '@/hooks/useProteins';
import { Atom, Upload, FileText, Database, Trash2, Eye, Settings, Pocket, CheckCircle, Clock, XCircle, ArrowRight } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import GridSetupModal from '@/components/GridSetupModal';
import Viewer3DModal from '@/components/Viewer3DModal';
import PocketDetectionView from './PocketDetectionView';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';

interface ProteinPreparationWorkflowProps {
  organizationId?: string;
}

const ProteinPreparationWorkflow: React.FC<ProteinPreparationWorkflowProps> = ({ organizationId }) => {
  const [activeTab, setActiveTab] = useState('input');
  const [inputMethod, setInputMethod] = useState<'pdb_id' | 'uniprot_id' | 'file' | 'sequence'>('pdb_id');
  const [pdbId, setPdbId] = useState('');
  const [fastaSequence, setFastaSequence] = useState('');
  const [proteinName, setProteinName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [gridModalOpen, setGridModalOpen] = useState(false);
  const [viewerModalOpen, setViewerModalOpen] = useState(false);
  const [selectedProtein, setSelectedProtein] = useState<any>(null);
  const [selectedProteins, setSelectedProteins] = useState<string[]>([]);
  const [uniprotId, setUniprotId] = useState('');
  const [pdbIdValid, setPdbIdValid] = useState<boolean | null>(null);
  const [pdbIdWarning, setPdbIdWarning] = useState<string | null>(null);

  // Preparation settings
  const [preparationSettings, setPreparationSettings] = useState({
    remove_water: true,
    add_hydrogens: true,
    assign_charges: true,
    remove_heteroatoms: true,
    optimize_side_chains: false,
    ph: 7.4,
    output_format: 'pdbqt' as 'pdbqt' | 'pdb' | 'mol2',
    detect_pockets: true
  });

  // Add state for selected pockets per protein
  const [selectedPocketsByProtein, setSelectedPocketsByProtein] = useState<Record<string, string[]>>({});
  const [expandedProteinIds, setExpandedProteinIds] = useState<string[]>([]);

  // Filters and Sort for "Ready for Docking" table
  const [readyFilters, setReadyFilters] = useState({ name: '', source: '' });
  const [readySort, setReadySort] = useState({ column: null, direction: 'asc' });

  const { data: proteins, isLoading } = useProteins();
  const createProteinMutation = useCreateProtein();
  const updateProteinMutation = useUpdateProtein();
  const deleteProteinMutation = useDeleteProtein();
  const { toast } = useToast();

  useEffect(() => {
    if (inputMethod === 'pdb_id' && pdbId) {
      setPdbIdValid(null);
      setPdbIdWarning(null);
      fetch('https://data.rcsb.org/graphql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: `query structure($id: String!) { entry(entry_id: $id) { pdbx_database_status { pdb_format_compatible } rcsb_accession_info { initial_release_date } } }`,
          variables: { id: pdbId.toUpperCase() }
        })
      })
        .then(res => res.json())
        .then(data => {
          const entry = data.data?.entry;
          if (!entry || !entry.pdbx_database_status?.pdb_format_compatible) {
            setPdbIdValid(false);
            setPdbIdWarning('PDB ID is not downloadable or not yet released. Please check the PDB ID.');
          } else {
            setPdbIdValid(true);
            setPdbIdWarning(null);
          }
        })
        .catch(() => {
          setPdbIdValid(false);
          setPdbIdWarning('Could not validate PDB ID. Please check your connection or try again.');
        });
    } else {
      setPdbIdValid(null);
      setPdbIdWarning(null);
    }
  }, [inputMethod, pdbId]);

  const sortedReadyProteins = useMemo(() => {
    let filtered = proteins?.filter(p => p.preparation_status === 'completed') || [];

    if (readyFilters.name) {
        filtered = filtered.filter(p => p.name?.toLowerCase().includes(readyFilters.name.toLowerCase()));
    }
    if (readyFilters.source) {
        filtered = filtered.filter(p => (p.pdb_id || 'Custom').toLowerCase().includes(readyFilters.source.toLowerCase()));
    }
    
    if (!readySort.column) return filtered;

    return [...filtered].sort((a, b) => {
        let aValue, bValue;
        switch(readySort.column) {
            case 'name': aValue = a.name; bValue = b.name; break;
            case 'source': aValue = a.pdb_id || 'Custom'; bValue = b.pdb_id || 'Custom'; break;
            case 'pockets': aValue = a.pockets?.length || 0; bValue = b.pockets?.length || 0; break;
            default: return 0;
        }
        if (aValue < bValue) return readySort.direction === 'asc' ? -1 : 1;
        if (aValue > bValue) return readySort.direction === 'asc' ? 1 : -1;
        return 0;
    });
  }, [proteins, readyFilters, readySort]);

  const handleSelectProtein = (proteinId: string) => {
    const isCurrentlySelected = selectedProteins.includes(proteinId);
    
    if (isCurrentlySelected) {
      // Deselect and collapse
      setSelectedProteins(prev => prev.filter(id => id !== proteinId));
      setExpandedProteinIds(prev => prev.filter(id => id !== proteinId));
    } else {
      // Select and expand
      setSelectedProteins(prev => [...prev, proteinId]);
      setExpandedProteinIds(prev => [...new Set([...prev, proteinId])]); // Use Set to avoid duplicates
    }
  };

  const toggleProteinExpansion = (proteinId: string) => {
    setExpandedProteinIds(prev =>
      prev.includes(proteinId)
        ? prev.filter(id => id !== proteinId)
        : [...prev, proteinId]
    );
  };

  const renderSortButton = (col, sortState, setSortState) => (
    <button
      type="button"
      className="ml-1 text-xs text-gray-500 hover:text-black"
      onClick={e => {
        e.stopPropagation();
        setSortState(prev => {
          if (prev.column !== col) return { column: col, direction: 'asc' };
          if (prev.direction === 'asc') return { column: col, direction: 'desc' };
          if (prev.direction === 'desc') return { column: null, direction: null };
          return { column: col, direction: 'asc' };
        });
      }}
      title="Sort"
    >
      {sortState.column === col ? (sortState.direction === 'asc' ? '▲' : '▼') : '⇅'}
    </button>
  );

  const handleCreateProtein = async () => {
    try {
      let sequence = '';
      let pdb_id_value = null;
      let uniprot_id_value = null;

      if (inputMethod === 'pdb_id') {
        if (!pdbId.trim()) {
          toast({
            variant: "destructive",
            title: "Error",
            description: "Please enter a PDB ID",
          });
          return;
        }
        
        // Fetch FASTA from RCSB
        const response = await fetch(`/api/proteins-fasta/fetch-fasta/${pdbId}`, {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
            // Add Cache-Control header to ensure a fresh fetch, bypassing browser cache for this request
            'Cache-Control': 'no-cache'
          }
        });
        
        // Check for non-successful response status codes before trying to parse JSON
        if (!response.ok) {
          let errorMessage = `Failed to fetch FASTA sequence for PDB ID ${pdbId}. Status: ${response.status}`;
          try {
            const errorData = await response.json();
            if (errorData.error) {
              errorMessage = errorData.error;
            } else if (errorData.details) {
              errorMessage = errorData.details;
            }
          } catch (jsonError) {
            // If response is not JSON (e.g., HTML for 304 or server error page), use a generic message
            if (response.status === 304) {
                 errorMessage = `FASTA sequence for PDB ID ${pdbId} not modified. Try a different PDB ID or clear browser cache if issues persist.`;
            } else {
                errorMessage = `Failed to fetch FASTA sequence for PDB ID ${pdbId}. Received non-JSON response with status ${response.status}.`;
            }
          }
          toast({
            variant: "destructive",
            title: "Fetch Error",
            description: errorMessage,
          });
          throw new Error(errorMessage);
        }
        
        // If status is OK, proceed to parse JSON
        const data = await response.json();
        sequence = data.sequence;
        pdb_id_value = data.pdb_id;
      } else if (inputMethod === 'uniprot_id') {
        if (!uniprotId.trim()) {
          toast({
            variant: "destructive",
            title: "Error",
            description: "Please enter a UniProt ID",
          });
          return;
        }
        
        // Fetch sequence from UniProt API
        try {
          const response = await fetch(`https://rest.uniprot.org/uniprotkb/${uniprotId.toUpperCase()}.fasta`);
          if (!response.ok) {
            throw new Error(`Failed to fetch UniProt sequence: ${response.status}`);
          }
          const data = await response.text();
          const lines = data.trim().split('\n');
          if (lines.length > 1) {
            sequence = lines.slice(1).join(''); // Remove header line and join sequence
          } else {
            throw new Error('Invalid FASTA format from UniProt');
          }
        } catch (error: any) {
          toast({
            variant: "destructive",
            title: "Error",
            description: `Failed to fetch UniProt sequence: ${error.message}`,
          });
          throw error;
        }
        
        uniprot_id_value = uniprotId;
      } else if (inputMethod === 'file') {
        if (!selectedFile) {
          toast({
            variant: "destructive",
            title: "Error",
            description: "Please select a file",
          });
          return;
        }
        
        // Read file content and validate
        const fileContent = await selectedFile.text();
        const fileExtension = selectedFile.name.split('.').pop()?.toLowerCase();
        
        // Validate file content based on extension
        if (fileExtension === 'pdb' || fileExtension === 'pdbqt') {
          // Check if it's a valid PDB/PDBQT file
          if (!fileContent.includes('ATOM') && !fileContent.includes('HETATM')) {
            toast({
              variant: "destructive",
              title: "Error",
              description: "Invalid PDB/PDBQT file format",
            });
            return;
          }
          sequence = fileContent;
        } else {
          // Treat as FASTA sequence
        sequence = fileContent;
        }
      } else if (inputMethod === 'sequence') {
        if (!fastaSequence.trim()) {
          toast({
            variant: "destructive",
            title: "Error",
            description: "Please enter a FASTA sequence",
          });
          return;
        }
        sequence = fastaSequence;
      }

      if (inputMethod === 'pdb_id' && pdbIdValid === false) {
        toast({
          variant: 'destructive',
          title: 'Invalid PDB ID',
          description: pdbIdWarning || 'The entered PDB ID is not valid or not downloadable.'
        });
        return;
      }

      const proteinData = {
        name: proteinName || `Protein_${Date.now()}`,
        pdb_id: pdb_id_value,
        uniprot_id: uniprot_id_value,
        description,
        sequence,
        preparation_status: 'pending' as const,
        preparationSettings: preparationSettings,
        selected: false
      };

      await createProteinMutation.mutateAsync(proteinData);
      
      // Reset form
      setPdbId('');
      setFastaSequence('');
      setProteinName('');
      setDescription('');
      setSelectedFile(null);
      
      toast({
        title: "Success",
        description: "Protein created successfully",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to create protein",
      });
    }
  };

  const handlePrepareProteins = async (proteinIds: string[]) => {
    // Validate preparation settings
    if (!preparationSettings.add_hydrogens && !preparationSettings.assign_charges) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "At least one of 'Add Hydrogens' or 'Assign Charges' must be enabled",
      });
      return;
    }

    try {
      for (const proteinId of proteinIds) {
        // Update status to processing
        await updateProteinMutation.mutateAsync({
          id: proteinId,
          data: { preparation_status: 'processing' }
        });

        try {
        // Call Python processing endpoint
          const response = await fetch('/api/proteins-process/process', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
          },
          body: JSON.stringify({
            protein_ids: [proteinId],
            preparation_settings: preparationSettings,
          }),
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({ error: 'Network error' }));
            throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
        }

        const result = await response.json();

          // Update protein with results based on backend response structure
          if (result.status === 'success') {
            await updateProteinMutation.mutateAsync({
              id: proteinId,
              data: {
                preparation_status: 'completed',
                prepared_pdb_path: result.prepared_files?.pdb || null,
                prepared_pdbqt_path: result.prepared_files?.pdbqt || null,
                pockets: result.pockets || [],
                p2rank_output_path: result.p2rank_output_path || null,
                p2rank_status: result.p2rank_status || 'completed',
                p2rank_pocket_count: result.p2rank_pocket_count || 0,
                p2rank_mean_score: result.p2rank_mean_score || null,
              },
            });
          } else {
            await updateProteinMutation.mutateAsync({
              id: proteinId,
              data: {
                preparation_status: 'failed',
              },
            });
            throw new Error(result.error || 'Protein preparation failed');
          }
        } catch (processingError: any) {
          // Update protein status to failed
        await updateProteinMutation.mutateAsync({
          id: proteinId,
          data: {
              preparation_status: 'failed',
          },
        });
          throw processingError;
        }
      }

      toast({
        title: "Success",
        description: "Proteins prepared successfully",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to prepare proteins",
      });
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const allowedTypes = ['.pdb', '.pdbqt'];
      const fileExtension = '.' + file.name.split('.').pop()?.toLowerCase();
      
      if (!allowedTypes.includes(fileExtension)) {
        toast({
          variant: "destructive",
          title: "Error",
          description: "Please select a PDB or PDBQT file",
        });
        return;
      }
      
      setSelectedFile(file);
    }
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedProteins(proteins?.map(p => p.id) || []);
    } else {
      setSelectedProteins([]);
    }
  };

  const handleDeleteSelected = async () => {
    try {
      for (const proteinId of selectedProteins) {
        await deleteProteinMutation.mutateAsync(proteinId);
      }
      setSelectedProteins([]);
      toast({
        title: "Success",
        description: "Selected proteins deleted successfully",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to delete proteins",
      });
    }
  };

  // Handler for selecting/unselecting a pocket
  const handleSelectPocket = (proteinId: string, pocketId: string) => {
    setSelectedPocketsByProtein(prev => {
      const selected = prev[proteinId] || [];
      const isSelected = selected.includes(pocketId);
      const newSelected = isSelected
        ? selected.filter(id => id !== pocketId)
        : [...selected, pocketId];
      return {
        ...prev,
        [proteinId]: newSelected
      };
    });
  };

  // Handler for select all pockets for a protein
  const handleSelectAllPockets = (proteinId: string, checked: boolean) => {
    setSelectedPocketsByProtein(prev => {
      const protein = proteins?.find(p => p.id === proteinId);
      return {
        ...prev,
        [proteinId]: checked && protein?.pockets ? protein.pockets.map(p => p.id) : []
      };
    });
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="h-4 w-4 text-green-600" />;
      case 'processing':
        return <Clock className="h-4 w-4 text-yellow-600" />;
      case 'failed':
        return <XCircle className="h-4 w-4 text-red-600" />;
      default:
        return <Clock className="h-4 w-4 text-gray-400" />;
    }
  };

  const getStatusBadge = (status: string) => {
    const variants = {
      completed: 'bg-green-100 text-green-700',
      processing: 'bg-yellow-100 text-yellow-700',
      failed: 'bg-red-100 text-red-700',
      pending: 'bg-gray-100 text-gray-700'
    };
    
    return (
      <Badge className={variants[status as keyof typeof variants] || variants.pending}>
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </Badge>
    );
  };

  return (
    <div className="space-y-6">
      <Card className="border-0 bg-white/60 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Atom className="h-6 w-6 text-blue-600" />
            <span>Protein Preparation Workflow</span>
          </CardTitle>
          <CardDescription>
            Prepare protein structures for molecular docking
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="input">Input</TabsTrigger>
              <TabsTrigger value="prepare">Prepare</TabsTrigger>
              <TabsTrigger value="ready">Ready for Docking</TabsTrigger>
            </TabsList>

            <TabsContent value="input" className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Protein Input</CardTitle>
                  <CardDescription>
                    Add proteins using PDB ID, file upload, or FASTA sequence
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label>Input Method</Label>
                    <Select value={inputMethod} onValueChange={(value: 'pdb_id' | 'uniprot_id' | 'file' | 'sequence') => setInputMethod(value)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pdb_id">
                          <div className="flex items-center space-x-2">
                            <Database className="h-4 w-4" />
                            <span>PDB ID</span>
                          </div>
                        </SelectItem>
                        <SelectItem value="uniprot_id">
                          <div className="flex items-center space-x-2">
                            <Database className="h-4 w-4" />
                            <span>UniProt ID</span>
                          </div>
                        </SelectItem>
                        <SelectItem value="file">
                          <div className="flex items-center space-x-2">
                            <Upload className="h-4 w-4" />
                            <span>File Upload</span>
                          </div>
                        </SelectItem>
                        <SelectItem value="sequence">
                          <div className="flex items-center space-x-2">
                            <FileText className="h-4 w-4" />
                            <span>FASTA Sequence</span>
                          </div>
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="protein-name">Protein Name</Label>
                      <Input
                        id="protein-name"
                        value={proteinName}
                        onChange={(e) => setProteinName(e.target.value)}
                        placeholder="Enter protein name"
                      />
                    </div>
                    <div>
                      <Label htmlFor="description">Description (Optional)</Label>
                      <Input
                        id="description"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Enter description"
                      />
                    </div>
                  </div>

                  {inputMethod === 'pdb_id' && (
                    <div>
                      <Label htmlFor="pdb-id">PDB ID</Label>
                      <Input
                        id="pdb-id"
                        value={pdbId}
                        onChange={(e) => setPdbId(e.target.value.toUpperCase())}
                        placeholder="e.g., 1ABC"
                        maxLength={4}
                      />
                      {inputMethod === 'pdb_id' && pdbIdWarning && (
                        <div style={{ color: 'red', marginTop: 4 }}>{pdbIdWarning}</div>
                      )}
                    </div>
                  )}

                  {inputMethod === 'uniprot_id' && (
                    <div>
                      <Label htmlFor="uniprot-id">UniProt ID</Label>
                      <Input
                        id="uniprot-id"
                        value={uniprotId}
                        onChange={(e) => setUniprotId(e.target.value.toUpperCase())}
                        placeholder="e.g., P12345"
                        maxLength={10}
                      />
                    </div>
                  )}

                  {inputMethod === 'file' && (
                    <div>
                      <Label htmlFor="file-upload">Upload PDB/PDBQT File</Label>
                      <Input
                        id="file-upload"
                        type="file"
                        accept=".pdb,.pdbqt"
                        onChange={handleFileChange}
                      />
                      {selectedFile && (
                        <p className="text-sm text-gray-600 mt-1">
                          Selected: {selectedFile.name}
                        </p>
                      )}
                    </div>
                  )}

                  {inputMethod === 'sequence' && (
                    <div>
                      <Label htmlFor="fasta-sequence">FASTA Sequence</Label>
                      <Textarea
                        id="fasta-sequence"
                        value={fastaSequence}
                        onChange={(e) => setFastaSequence(e.target.value)}
                        placeholder="Enter FASTA sequence..."
                        rows={6}
                      />
                    </div>
                  )}

                  <Button onClick={handleCreateProtein} disabled={createProteinMutation.isPending || (inputMethod === 'pdb_id' && pdbIdValid === false)}>
                    {createProteinMutation.isPending ? 'Adding...' : 'Add Protein'}
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="prepare" className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Preparation Settings</CardTitle>
                  <CardDescription>
                    Configure protein preparation parameters
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="flex items-center space-x-2">
                      <Switch
                        checked={preparationSettings.remove_water}
                        onCheckedChange={(checked) => 
                          setPreparationSettings(prev => ({ ...prev, remove_water: checked }))
                        }
                      />
                      <Label>Remove Water</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Switch
                        checked={preparationSettings.add_hydrogens}
                        onCheckedChange={(checked) => 
                          setPreparationSettings(prev => ({ ...prev, add_hydrogens: checked }))
                        }
                      />
                      <Label>Add Hydrogens</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Switch
                        checked={preparationSettings.assign_charges}
                        onCheckedChange={(checked) => 
                          setPreparationSettings(prev => ({ ...prev, assign_charges: checked }))
                        }
                      />
                      <Label>Assign Charges</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Switch
                        checked={preparationSettings.remove_heteroatoms}
                        onCheckedChange={(checked) => 
                          setPreparationSettings(prev => ({ ...prev, remove_heteroatoms: checked }))
                        }
                      />
                      <Label>Remove Heteroatoms</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Switch
                        checked={preparationSettings.optimize_side_chains}
                        onCheckedChange={(checked) => 
                          setPreparationSettings(prev => ({ ...prev, optimize_side_chains: checked }))
                        }
                      />
                      <Label>Optimize Side Chains</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Switch
                        checked={preparationSettings.detect_pockets}
                        disabled={true}
                        onCheckedChange={(checked) => 
                          setPreparationSettings(prev => ({ ...prev, detect_pockets: checked }))
                        }
                      />
                      <Label className="flex items-center">
                        Detect Pockets
                        <Badge variant="secondary" className="ml-2">Required</Badge>
                      </Label>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>pH</Label>
                      <Input
                        type="number"
                        step="0.1"
                        value={preparationSettings.ph}
                        onChange={(e) => 
                          setPreparationSettings(prev => ({ ...prev, ph: parseFloat(e.target.value) }))
                        }
                      />
                    </div>
                    <div>
                      <Label>Output Format</Label>
                      <Select
                        value={preparationSettings.output_format}
                        onValueChange={(value: 'pdbqt' | 'pdb' | 'mol2') => 
                          setPreparationSettings(prev => ({ ...prev, output_format: value }))
                        }
                      >
                        <SelectTrigger>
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
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Proteins to Prepare</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {proteins?.filter(p => p.preparation_status === 'pending').map((protein) => (
                      <div key={protein.id} className="flex items-center justify-between p-3 border rounded">
                        <div>
                          <h4 className="font-medium">{protein.name}</h4>
                          <p className="text-sm text-gray-600">{protein.pdb_id || 'Custom sequence'}</p>
                        </div>
                        <Button
                          size="sm"
                          onClick={() => handlePrepareProteins([protein.id])}
                          disabled={updateProteinMutation.isPending}
                        >
                          <Settings className="h-4 w-4 mr-2" />
                          Prepare
                        </Button>
                      </div>
                    ))}
                    
                    {proteins?.filter(p => p.preparation_status === 'pending').length === 0 && (
                      <p className="text-gray-500 text-center py-4">No proteins ready for preparation</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="ready" className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Ready for Docking</CardTitle>
                  <CardDescription>
                    Manage prepared proteins and their detected pockets for docking simulations
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex justify-between items-center mb-4">
                      <div className="flex items-center space-x-2">
                          <Checkbox
                              checked={proteins?.length > 0 && selectedProteins.length === proteins?.filter(p => p.preparation_status === 'completed').length}
                              onCheckedChange={(checked) => handleSelectAll(checked === true)}
                          />
                          <Label>Select All</Label>
                      </div>
                      <div className="flex space-x-2">
                          <Button
                              variant="outline"
                              size="sm"
                              onClick={async () => {
                                const selectedReadyProteins = proteins?.filter(p =>
                                  p.preparation_status === 'completed' &&
                                  selectedProteins.includes(p.id)
                                ) || [];
                                if (selectedReadyProteins.length > 0) {
                                  for (const protein of selectedReadyProteins) {
                                    const selectedPocketIds = selectedPocketsByProtein[protein.id] || [];
                                    await updateProteinMutation.mutateAsync({
                                      id: protein.id,
                                      data: { selected: true, pocket_ids: selectedPocketIds }
                                    });
                                  }
                                  toast({
                                    title: "Success",
                                    description: `${selectedReadyProteins.length} protein(s) moved to docking`,
                                  });
                                }
                              }}
                              disabled={selectedProteins.length === 0}
                          >
                              <ArrowRight className="h-4 w-4 mr-2" />
                              Move to Docking ({selectedProteins.length})
                          </Button>
                          {selectedProteins.length > 0 && (
                              <Button variant="destructive" size="sm" onClick={handleDeleteSelected}>
                                  <Trash2 className="h-4 w-4 mr-2" />
                                  Delete Selected ({selectedProteins.length})
                              </Button>
                          )}
                      </div>
                  </div>
                  <Table>
                      <TableHeader>
                          <TableRow>
                              <TableHead className="w-12"></TableHead>
                              <TableHead>Name {renderSortButton('name', readySort, setReadySort)}</TableHead>
                              <TableHead>Source {renderSortButton('source', readySort, setReadySort)}</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead>Pockets {renderSortButton('pockets', readySort, setReadySort)}</TableHead>
                              <TableHead>Actions</TableHead>
                          </TableRow>
                          <TableRow>
                              <TableHead></TableHead>
                              <TableHead>
                                <Input placeholder="Filter by name..." value={readyFilters.name} onChange={e => setReadyFilters(f => ({...f, name: e.target.value}))} />
                              </TableHead>
                              <TableHead>
                                <Input placeholder="Filter by source..." value={readyFilters.source} onChange={e => setReadyFilters(f => ({...f, source: e.target.value}))} />
                              </TableHead>
                              <TableHead></TableHead>
                              <TableHead></TableHead>
                              <TableHead></TableHead>
                          </TableRow>
                      </TableHeader>
                      <TableBody>
                          {sortedReadyProteins.flatMap(protein => {
                            const rows = [
                              <TableRow key={protein.id}>
                                  <TableCell>
                                      <Checkbox
                                          checked={selectedProteins.includes(protein.id)}
                                          onCheckedChange={() => handleSelectProtein(protein.id)}
                                      />
                                  </TableCell>
                                  <TableCell className="font-medium">{protein.name}</TableCell>
                                  <TableCell>{protein.pdb_id || 'Custom'}</TableCell>
                                  <TableCell>{getStatusBadge(protein.preparation_status)}</TableCell>
                                  <TableCell>{protein.pockets?.length || 0}</TableCell>
                                  <TableCell>
                                      <div className="flex items-center space-x-2">
                                          <Button variant="outline" size="sm" onClick={() => { setSelectedProtein(protein); setViewerModalOpen(true); }}>
                                              <Eye className="h-4 w-4" />
                                          </Button>
                                          <Button variant="outline" size="sm" onClick={() => toggleProteinExpansion(protein.id)}>
                                              <Pocket className="h-4 w-4" />
                                          </Button>
                                      </div>
                                  </TableCell>
                              </TableRow>
                            ];

                            if (expandedProteinIds.includes(protein.id) && protein.pockets && protein.pockets.length > 0) {
                              rows.push(
                                <TableRow key={`${protein.id}-pockets`}>
                                    <TableCell colSpan={6}>
                                        <div className="p-4 bg-gray-50">
                                            <PocketDetectionView
                                              protein={protein}
                                              onViewPocket={(pocket) => {
                                                setSelectedProtein({ ...protein, selectedPocket: pocket });
                                                setViewerModalOpen(true);
                                              }}
                                              selectedPocketIds={selectedPocketsByProtein[protein.id] || []}
                                              onSelectPocket={(pocketId) => handleSelectPocket(protein.id, pocketId)}
                                              onSelectAll={(checked) => handleSelectAllPockets(protein.id, checked)}
                                              pocketSelectionEnabled={selectedProteins.includes(protein.id)}
                                            />
                                        </div>
                                    </TableCell>
                                </TableRow>
                              );
                            }
                            
                            return rows;
                          })}
                      </TableBody>
                  </Table>

                  {sortedReadyProteins.length === 0 && (
                      <p className="text-gray-500 text-center py-4">No proteins ready for docking</p>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {selectedProtein && (
        <Viewer3DModal
          isOpen={viewerModalOpen}
          onClose={() => setViewerModalOpen(false)}
          data={selectedProtein}
          type="protein"
        />
      )}
    </div>
  );
};

export default ProteinPreparationWorkflow;
