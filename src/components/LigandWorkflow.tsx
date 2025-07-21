import React, { useState, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Trash2, Download, Search, Upload, Plus, Eye, Settings, Play, ArrowRight } from 'lucide-react';
import { useLigands, useCreateLigand, useUpdateLigand, useDeleteLigand, useFetchFromPubChem, useProcessLigands } from '@/hooks/useLigands';
import { useToast } from '@/hooks/use-toast';
import Papa from 'papaparse';
import Viewer3DModal from './Viewer3DModal';
import JobCreationForm from './JobCreationForm';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { apiClient } from '@/lib/api';
import { v4 as uuidv4 } from 'uuid';

type LigandPropertiesResponse = {
  status: string;
  properties: {
    molecular_weight: number;
    logP: number;
    hbd: number;
    hba: number;
    rotatable_bonds: number;
    tpsa: number;
    lipinski_compliant: boolean;
    molecular_formula: string;
    [key: string]: any;
  };
  standardized_smiles: string;
};

const LigandWorkflow = () => {
  const { data: ligands = [], isLoading } = useLigands();
  const createLigandMutation = useCreateLigand();
  const updateLigandMutation = useUpdateLigand();
  const deleteLigandMutation = useDeleteLigand();
  const fetchFromPubChemMutation = useFetchFromPubChem();
  const processLigandsMutation = useProcessLigands();
  const { toast } = useToast();

  const [inputMethod, setInputMethod] = useState<'pubchem' | 'smiles' | 'csv' | 'upload'>('pubchem');
  const [pubchemId, setPubchemId] = useState('');
  const [smilesInput, setSmilesInput] = useState('');
  const [ligandName, setLigandName] = useState('');
  const [csvData, setCsvData] = useState<any[]>([]);
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  const [selectedLigandForViewer, setSelectedLigandForViewer] = useState<any>(null);
  const [isJobFormOpen, setIsJobFormOpen] = useState(false);
  const [selectedLigandIds, setSelectedLigandIds] = useState<string[]>([]);
  const [preparationSettings, setPreparationSettings] = useState({
    calculate_properties: true,
    generate_conformers: true,
    optimize_geometry: true,
    assign_charges: true,
    ph: 7.4,
    max_conformers: 10,
    output_formats: ['PDBQT'],
  });
  const [confirmDelete, setConfirmDelete] = useState<{ id: string, hasDocking: boolean } | null>(null);
  const [isCheckingDocking, setIsCheckingDocking] = useState(false);

  // Filters and Sort for "All Ligands" table
  const [allLigandsFilters, setAllLigandsFilters] = useState({ name: '', source: '', status: '' });
  const [allLigandsSort, setAllLigandsSort] = useState({ column: null, direction: 'asc' });

  // Filters and Sort for "Ready for Docking" table
  const [readyLigandsFilters, setReadyLigandsFilters] = useState({ name: '', formula: '', mwMin: '', mwMax: '', logpMin: '', logpMax: '', lipinski: '' });
  const [readyLigandsSort, setReadyLigandsSort] = useState({ column: null, direction: 'asc' });

  // Generic sort button renderer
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

  const sortedAllLigands = useMemo(() => {
    let filtered = ligands;

    if (allLigandsFilters.name) {
      filtered = filtered.filter(l => l.name?.toLowerCase().includes(allLigandsFilters.name.toLowerCase()));
    }
    if (allLigandsFilters.source) {
      filtered = filtered.filter(l => (l.pubchem_id ? `PubChem: ${l.pubchem_id}` : 'SMILES').toLowerCase().includes(allLigandsFilters.source.toLowerCase()));
    }
    if (allLigandsFilters.status) {
      filtered = filtered.filter(l => l.preparation_status === allLigandsFilters.status);
    }
    
    if (!allLigandsSort.column) return filtered;

    return [...filtered].sort((a, b) => {
      let aValue, bValue;
      switch(allLigandsSort.column) {
        case 'name': aValue = a.name; bValue = b.name; break;
        case 'source': aValue = a.pubchem_id || ''; bValue = b.pubchem_id || ''; break;
        case 'status': aValue = a.preparation_status; bValue = b.preparation_status; break;
        default: return 0;
      }
      if (aValue < bValue) return allLigandsSort.direction === 'asc' ? -1 : 1;
      if (aValue > bValue) return allLigandsSort.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [ligands, allLigandsFilters, allLigandsSort]);

  const sortedReadyLigands = useMemo(() => {
    let filtered = ligands.filter(l => l.preparation_status === 'completed');

    if (readyLigandsFilters.name) filtered = filtered.filter(l => l.name?.toLowerCase().includes(readyLigandsFilters.name.toLowerCase()));
    if (readyLigandsFilters.formula) filtered = filtered.filter(l => l.molecular_formula?.toLowerCase().includes(readyLigandsFilters.formula.toLowerCase()));
    if (readyLigandsFilters.mwMin) filtered = filtered.filter(l => Number(l.molecular_weight) >= Number(readyLigandsFilters.mwMin));
    if (readyLigandsFilters.mwMax) filtered = filtered.filter(l => Number(l.molecular_weight) <= Number(readyLigandsFilters.mwMax));
    if (readyLigandsFilters.logpMin) filtered = filtered.filter(l => Number(l.logp) >= Number(readyLigandsFilters.logpMin));
    if (readyLigandsFilters.logpMax) filtered = filtered.filter(l => Number(l.logp) <= Number(readyLigandsFilters.logpMax));
    if (readyLigandsFilters.lipinski) filtered = filtered.filter(l => (l.lipinski_compliant ? 'Pass' : 'Fail') === readyLigandsFilters.lipinski);

    if (!readyLigandsSort.column) return filtered;

    return [...filtered].sort((a, b) => {
      let aValue, bValue;
      switch(readyLigandsSort.column) {
        case 'name': aValue = a.name; bValue = b.name; break;
        case 'formula': aValue = a.molecular_formula || ''; bValue = b.molecular_formula || ''; break;
        case 'mw': aValue = Number(a.molecular_weight); bValue = Number(b.molecular_weight); break;
        case 'logp': aValue = Number(a.logp); bValue = Number(b.logp); break;
        case 'lipinski': aValue = a.lipinski_compliant; bValue = b.lipinski_compliant; break;
        default: return 0;
      }
      if (aValue < bValue) return readyLigandsSort.direction === 'asc' ? -1 : 1;
      if (aValue > bValue) return readyLigandsSort.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [ligands, readyLigandsFilters, readyLigandsSort]);

  const handleCreateLigand = useCallback(async () => {
    try {
      if (inputMethod === 'pubchem' && pubchemId) {
        // Fetch SMILES from PubChem, then calculate properties
        const pubchemResult = await fetchFromPubChemMutation.mutateAsync({
          cid: pubchemId,
          name: ligandName || `PubChem_${pubchemId}`
        });
        const smiles = pubchemResult?.smiles_string;
        if (smiles) {
          // Call backend to calculate properties and standardize
          const propRes = await apiClient.request('/ligands/calculate-properties', {
            method: 'POST',
            body: JSON.stringify({ smiles })
          }) as LigandPropertiesResponse;
          if (propRes?.properties?.molecular_weight > 500) {
            toast({
              variant: 'destructive',
              title: 'Ligand too large',
              description: 'Molecular weight exceeds 500. Ligand will not be added.'
            });
            return;
          }
          await createLigandMutation.mutateAsync({
            id: pubchemResult.id, // Pass the id from PubChem fetch
            pubchem_id: pubchemResult.pubchem_id, // Pass the pubchem_id from PubChem fetch
            name: ligandName || `PubChem_${pubchemId}`,
            smiles_string: propRes.standardized_smiles,
            molecular_formula: propRes.properties.molecular_formula,
            molecular_weight: propRes.properties.molecular_weight,
            logp: propRes.properties.logP,
            hbd: propRes.properties.hbd,
            hba: propRes.properties.hba,
            rotatable_bonds: propRes.properties.rotatable_bonds,
            tpsa: propRes.properties.tpsa,
            lipinski_compliant: propRes.properties.lipinski_compliant,
            preparation_status: 'pending',
            preparation_settings: {}
          });
        }
        setPubchemId('');
        setLigandName('');
        return;
      } else if (inputMethod === 'smiles' && smilesInput) {
        // Call backend to calculate properties and standardize
        const propRes = await apiClient.request('/ligands/calculate-properties', {
          method: 'POST',
          body: JSON.stringify({ smiles: smilesInput })
        }) as LigandPropertiesResponse;
        if (propRes?.properties?.molecular_weight > 500) {
          toast({
            variant: 'destructive',
            title: 'Ligand too large',
            description: 'Molecular weight exceeds 500. Ligand will not be added.'
          });
          return;
        }
        await createLigandMutation.mutateAsync({
          id: uuidv4(), // Generate UUID for new ligand
          name: ligandName || 'Custom_SMILES',
          smiles_string: propRes.standardized_smiles,
          molecular_formula: propRes.properties.molecular_formula,
          molecular_weight: propRes.properties.molecular_weight,
          logp: propRes.properties.logP,
          hbd: propRes.properties.hbd,
          hba: propRes.properties.hba,
          rotatable_bonds: propRes.properties.rotatable_bonds,
          tpsa: propRes.properties.tpsa,
          lipinski_compliant: propRes.properties.lipinski_compliant,
          preparation_status: 'pending',
          preparation_settings: {}
        });
        setSmilesInput('');
        setLigandName('');
      }
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error?.response?.data?.error || error.message || 'Failed to add ligand',
      });
      console.error('Create ligand error:', error);
    }
  }, [inputMethod, pubchemId, smilesInput, ligandName, fetchFromPubChemMutation, createLigandMutation, toast]);

  const handleFileUpload = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.name.endsWith('.csv')) {
      Papa.parse(file, {
        header: true,
        complete: (results) => {
          setCsvData(results.data as any[]);
          toast({
            title: "CSV Loaded",
            description: `Found ${results.data.length} ligands`,
          });
        },
        error: (error) => {
          toast({
            variant: "destructive",
            title: "Error",
            description: "Failed to parse CSV file",
          });
        }
      });
    }
  }, [toast]);

  const handleProcessCsv = useCallback(async () => {
    if (csvData.length === 0) return;
    for (const row of csvData) {
      try {
        const smiles = row.canonicalsmiles || row.CANONICALSMILES || row.smiles || row.SMILES;
        if (!smiles) continue;
        // Call backend to calculate properties and standardize
        const propRes = await apiClient.request('/ligands/calculate-properties', {
          method: 'POST',
          body: JSON.stringify({ smiles })
        }) as LigandPropertiesResponse;
        if (propRes?.properties?.molecular_weight > 500) {
          toast({
            variant: 'destructive',
            title: 'Ligand too large',
            description: `Ligand ${row.name || ''} MW > 500. Skipped.`
          });
          continue;
        }
        await createLigandMutation.mutateAsync({
          id: uuidv4(), // Generate UUID for new ligand
          name: row.name || 'CSV_Ligand',
          smiles_string: propRes.standardized_smiles,
          molecular_formula: propRes.properties.molecular_formula,
          molecular_weight: propRes.properties.molecular_weight,
          logp: propRes.properties.logP,
          hbd: propRes.properties.hbd,
          hba: propRes.properties.hba,
          rotatable_bonds: propRes.properties.rotatable_bonds,
          tpsa: propRes.properties.tpsa,
          lipinski_compliant: propRes.properties.lipinski_compliant,
          pubchem_id: row.pubchem_id || row.cid,
          preparation_status: 'pending',
          preparation_settings: {}
        });
      } catch (error) {
        toast({
          variant: 'destructive',
          title: 'Error',
          description: error?.response?.data?.error || error.message || 'Failed to add ligand',
        });
        console.error('Error processing CSV row:', error);
      }
    }
    setCsvData([]);
    toast({
      title: "Success",
      description: "CSV ligands processed successfully",
    });
  }, [csvData, createLigandMutation, toast]);

  const handleSelectAll = useCallback((checked: boolean) => {
    if (checked) {
      const readyLigands = ligands.filter(l => l.preparation_status === 'completed');
      setSelectedLigandIds(readyLigands.map(l => l.id));
      
      // Update all ready ligands to selected state
      readyLigands.forEach(ligand => {
        updateLigandMutation.mutate({
          id: ligand.id,
          data: { selected: true }
        });
      });
    } else {
      setSelectedLigandIds([]);
      // Update all ligands to unselected state
      ligands.forEach(ligand => {
        if (ligand.selected) {
          updateLigandMutation.mutate({
            id: ligand.id,
            data: { selected: false }
          });
        }
      });
    }
  }, [ligands, updateLigandMutation]);

  const handleSelectLigand = useCallback((ligandId: string, checked: boolean) => {
    console.log('Selecting ligand:', { ligandId, checked });
    console.log('Current selected ligands:', selectedLigandIds);
    
    updateLigandMutation.mutate({
      id: ligandId,
      data: { selected: checked }
    });
    
    if (checked) {
      setSelectedLigandIds(prev => {
        const newIds = [...prev, ligandId];
        console.log('New selected ligands:', newIds);
        return newIds;
      });
    } else {
      setSelectedLigandIds(prev => {
        const newIds = prev.filter(id => id !== ligandId);
        console.log('New selected ligands:', newIds);
        return newIds;
      });
    }
  }, [updateLigandMutation]);

  const handleDeleteSelected = useCallback(() => {
    selectedLigandIds.forEach(id => {
      deleteLigandMutation.mutate({ id });
    });
    setSelectedLigandIds([]);
  }, [selectedLigandIds, deleteLigandMutation]);

  const handleView3D = useCallback((ligand: any) => {
    setSelectedLigandForViewer(ligand);
    setIsViewerOpen(true);
  }, []);

  // Calculate properties using RDKit (mock implementation)
  const calculateProperties = useCallback(async (smiles: string) => {
    // This would use RDKit to calculate molecular properties
    // For now, returning mock data
    return {
      molecular_weight: 250.5,
      logp: 2.1,
      hbd: 2,
      hba: 4,
      rotatable_bonds: 3,
      tpsa: 58.2,
      lipinski_compliant: true
    };
  }, []);

  const readyLigands = ligands.filter(l => l.preparation_status === 'completed');
  const selectedCount = selectedLigandIds.length;

  const handlePrepareLigands = async () => {
    if (selectedLigandIds.length === 0) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please select ligands to prepare",
      });
      return;
    }
    try {
      console.log('Preparing ligands:', selectedLigandIds);
      console.log('Preparation settings:', preparationSettings);
      console.log('Available ligands:', ligands);
      
      // Check if selected ligands exist in the available ligands
      const missingLigands = selectedLigandIds.filter(id => 
        !ligands.some(ligand => ligand.id === id)
      );
      
      if (missingLigands.length > 0) {
        console.error('Selected ligands not found in available ligands:', missingLigands);
        toast({
          variant: "destructive",
          title: "Error",
          description: "Some selected ligands were not found. Please refresh the page and try again.",
        });
        return;
      }

      // Check if ligands are already processed
      const alreadyProcessed = selectedLigandIds.filter(id => {
        const ligand = ligands.find(l => l.id === id);
        return ligand?.preparation_status === 'completed';
      });

      if (alreadyProcessed.length > 0) {
        toast({
          variant: "destructive",
          title: "Error",
          description: "Some selected ligands are already processed. Please select only unprocessed ligands.",
        });
        return;
      }
      
      await processLigandsMutation.mutateAsync({
        ligand_ids: selectedLigandIds,
        preparation_settings: preparationSettings
      });
      setSelectedLigandIds([]);
    } catch (error) {
      console.error('Ligand preparation error:', error);
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to prepare ligands",
      });
    }
  };

  const checkAndDeleteLigand = async (ligandId: string) => {
    setIsCheckingDocking(true);
    try {
      // Check if docking results exist for this ligand
      const results = await apiClient.getDockingResults();
      const hasDocking = results.some((r: any) => r.ligand_id === ligandId);
      if (hasDocking) {
        setConfirmDelete({ id: ligandId, hasDocking: true });
      } else {
        deleteLigandMutation.mutate({ id: ligandId });
      }
    } catch (e) {
      deleteLigandMutation.mutate({ id: ligandId });
    } finally {
      setIsCheckingDocking(false);
    }
  };

  return (
    <div className="space-y-6">
      <Tabs defaultValue="input" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="input">Ligand Input</TabsTrigger>
          <TabsTrigger value="prepare">Prepare</TabsTrigger>
          <TabsTrigger value="ready">Ready for Docking ({readyLigands.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="input" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Add Ligands</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label>Input Method</Label>
                <Select value={inputMethod} onValueChange={(value: any) => setInputMethod(value)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pubchem">PubChem CID</SelectItem>
                    <SelectItem value="smiles">SMILES String</SelectItem>
                    <SelectItem value="csv">CSV File</SelectItem>
                    <SelectItem value="upload">Upload File</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {inputMethod === 'pubchem' && (
                <div className="space-y-3">
                  <div>
                    <Label htmlFor="pubchem-id">PubChem CID</Label>
                    <Input
                      id="pubchem-id"
                      value={pubchemId}
                      onChange={(e) => setPubchemId(e.target.value)}
                      placeholder="e.g., 2244"
                    />
                  </div>
                  <div>
                    <Label htmlFor="ligand-name">Name (optional)</Label>
                    <Input
                      id="ligand-name"
                      value={ligandName}
                      onChange={(e) => setLigandName(e.target.value)}
                      placeholder="Ligand name"
                    />
                  </div>
                  <Button onClick={handleCreateLigand} disabled={!pubchemId}>
                    <Search className="h-4 w-4 mr-2" />
                    Fetch from PubChem
                  </Button>
                </div>
              )}

              {inputMethod === 'smiles' && (
                <div className="space-y-3">
                  <div>
                    <Label htmlFor="smiles-input">SMILES String</Label>
                    <Textarea
                      id="smiles-input"
                      value={smilesInput}
                      onChange={(e) => setSmilesInput(e.target.value)}
                      placeholder="Enter SMILES string"
                    />
                  </div>
                  <div>
                    <Label htmlFor="ligand-name">Name</Label>
                    <Input
                      id="ligand-name"
                      value={ligandName}
                      onChange={(e) => setLigandName(e.target.value)}
                      placeholder="Ligand name"
                    />
                  </div>
                  <Button onClick={handleCreateLigand} disabled={!smilesInput}>
                    <Plus className="h-4 w-4 mr-2" />
                    Add Ligand
                  </Button>
                </div>
              )}

              {inputMethod === 'csv' && (
                <div className="space-y-3">
                  <div>
                    <Label htmlFor="csv-file">CSV File</Label>
                    <Input
                      id="csv-file"
                      type="file"
                      accept=".csv"
                      onChange={handleFileUpload}
                    />
                    <p className="text-xs text-gray-500 mt-2">
                      <b>Sample CSV template:</b><br />
                      name,canonicalsmiles,description<br />
                      Aspirin,CC(=O)OC1=CC=CC=C1C(=O)O,Common pain reliever<br />
                      Caffeine,CN1C=NC2=C1C(=O)N(C(=O)N2C)C,Stimulant<br />
                    </p>
                  </div>
                  {csvData.length > 0 && (
                    <div>
                      <p className="text-sm text-gray-600 mb-2">
                        Found {csvData.length} ligands in CSV
                      </p>
                      <Button onClick={handleProcessCsv}>
                        <Upload className="h-4 w-4 mr-2" />
                        Add Ligands
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {inputMethod === 'upload' && (
                <div className="space-y-3">
                  <div>
                    <Label htmlFor="file-upload">Upload File</Label>
                    <Input
                      id="file-upload"
                      type="file"
                      accept=".sdf,.mol,.mol2,.pdb"
                      onChange={handleFileUpload}
                    />
                  </div>
                  <p className="text-sm text-gray-500">
                    Supported formats: SDF, MOL, MOL2, PDB
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Ligand List */}
          <Card>
            <CardHeader>
              <CardTitle>All Ligands</CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="text-center py-4">Loading ligands...</div>
              ) : ligands.length === 0 ? (
                <div className="text-center py-4 text-gray-500">No ligands found</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>
                        <Checkbox
                          checked={selectedLigandIds.length === sortedAllLigands.length && sortedAllLigands.length > 0}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setSelectedLigandIds(sortedAllLigands.map(l => l.id));
                            } else {
                              setSelectedLigandIds([]);
                            }
                          }}
                        />
                      </TableHead>
                      <TableHead>Name {renderSortButton('name', allLigandsSort, setAllLigandsSort)}</TableHead>
                      <TableHead>Source {renderSortButton('source', allLigandsSort, setAllLigandsSort)}</TableHead>
                      <TableHead>Status {renderSortButton('status', allLigandsSort, setAllLigandsSort)}</TableHead>
                      <TableHead>Properties</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                    <TableRow>
                        <TableHead></TableHead>
                        <TableHead>
                          <Input placeholder="Filter by name..." value={allLigandsFilters.name} onChange={e => setAllLigandsFilters(f => ({...f, name: e.target.value}))} />
                        </TableHead>
                        <TableHead>
                           <Input placeholder="Filter by source..." value={allLigandsFilters.source} onChange={e => setAllLigandsFilters(f => ({...f, source: e.target.value}))} />
                        </TableHead>
                        <TableHead>
                          <Select 
                            value={allLigandsFilters.status || 'all'} 
                            onValueChange={val => setAllLigandsFilters(f => ({...f, status: val === 'all' ? '' : val}))}
                          >
                            <SelectTrigger><SelectValue placeholder="Filter by status..." /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="all">All</SelectItem>
                              <SelectItem value="pending">Pending</SelectItem>
                              <SelectItem value="processing">Processing</SelectItem>
                              <SelectItem value="completed">Completed</SelectItem>
                              <SelectItem value="failed">Failed</SelectItem>
                            </SelectContent>
                          </Select>
                        </TableHead>
                        <TableHead></TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedAllLigands.map((ligand) => (
                      <TableRow key={ligand.id}>
                        <TableCell>
                          <Checkbox
                            checked={selectedLigandIds.includes(ligand.id)}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedLigandIds(prev => [...prev, ligand.id]);
                              } else {
                                setSelectedLigandIds(prev => prev.filter(id => id !== ligand.id));
                              }
                            }}
                          />
                        </TableCell>
                        <TableCell className="font-medium">{ligand.name}</TableCell>
                        <TableCell>
                          {ligand.pubchem_id ? `PubChem: ${ligand.pubchem_id}` : 'SMILES'}
                        </TableCell>
                        <TableCell>
                          <Badge variant={ligand.preparation_status === 'completed' ? 'default' : 'secondary'}>
                            {ligand.preparation_status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {ligand.molecular_weight && (
                            <span className="text-sm">MW: {ligand.molecular_weight}</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex space-x-2">
                            <Button size="sm" variant="ghost" onClick={() => handleView3D(ligand)}>
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button 
                              size="sm" 
                              variant="ghost" 
                              onClick={() => checkAndDeleteLigand(ligand.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="prepare" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Preparation Settings</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="calc-props"
                    checked={preparationSettings.calculate_properties}
                    onCheckedChange={(checked) => 
                      setPreparationSettings(prev => ({ 
                        ...prev, 
                        calculate_properties: checked === true 
                      }))
                    }
                    disabled
                  />
                  <Label htmlFor="calc-props">Calculate Properties</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="gen-conf"
                    checked={preparationSettings.generate_conformers}
                    onCheckedChange={(checked) => 
                      setPreparationSettings(prev => ({ 
                        ...prev, 
                        generate_conformers: checked === true 
                      }))
                    }
                  />
                  <Label htmlFor="gen-conf">Generate Conformers</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="opt-geom"
                    checked={preparationSettings.optimize_geometry}
                    onCheckedChange={(checked) => 
                      setPreparationSettings(prev => ({ 
                        ...prev, 
                        optimize_geometry: checked === true 
                      }))
                    }
                  />
                  <Label htmlFor="opt-geom">Optimize Geometry</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="assign-charges"
                    checked={preparationSettings.assign_charges}
                    onCheckedChange={(checked) => 
                      setPreparationSettings(prev => ({ 
                        ...prev, 
                        assign_charges: checked === true 
                      }))
                    }
                  />
                  <Label htmlFor="assign-charges">Assign Charges</Label>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="ph">pH</Label>
                  <Input
                    id="ph"
                    type="number"
                    step="0.1"
                    value={preparationSettings.ph}
                    onChange={(e) => setPreparationSettings(prev => ({ 
                      ...prev, 
                      ph: parseFloat(e.target.value) || 7.4 
                    }))}
                  />
                </div>
                <div>
                  <Label htmlFor="max-conf">Max Conformers</Label>
                  <Input
                    id="max-conf"
                    type="number"
                    value={preparationSettings.max_conformers}
                    onChange={(e) => setPreparationSettings(prev => ({ 
                      ...prev, 
                      max_conformers: parseInt(e.target.value) || 10 
                    }))}
                  />
                </div>
              </div>
              <div>
                <Label>Output Format(s)</Label>
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="output-pdbqt"
                    checked={preparationSettings.output_formats.includes('PDBQT')}
                    onCheckedChange={(checked) => {
                      setPreparationSettings(prev => {
                        const currentFormats = prev.output_formats || [];
                        if (checked) {
                          return { ...prev, output_formats: [...currentFormats, 'PDBQT'] };
                        } else {
                          return { ...prev, output_formats: currentFormats.filter(f => f !== 'PDBQT') };
                        }
                      });
                    }}
                  />
                  <Label htmlFor="output-pdbqt">PDBQT</Label>
                </div>
                <div className="flex items-center space-x-2 mt-2">
                  <Checkbox
                    id="output-pdb"
                    checked={preparationSettings.output_formats.includes('PDB')}
                    onCheckedChange={(checked) => {
                      setPreparationSettings(prev => {
                        const currentFormats = prev.output_formats || [];
                        if (checked) {
                          return { ...prev, output_formats: [...currentFormats, 'PDB'] };
                        } else {
                          return { ...prev, output_formats: currentFormats.filter(f => f !== 'PDB') };
                        }
                      });
                    }}
                  />
                  <Label htmlFor="output-pdb">PDB</Label>
                </div>
              </div>
              <Button 
                onClick={handlePrepareLigands}
                disabled={selectedLigandIds.length === 0 || processLigandsMutation.isPending}
                className="w-full"
              >
                {processLigandsMutation.isPending ? 'Preparing...' : `Prepare ${selectedLigandIds.length} Ligands`}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ready" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>Ready for Docking</span>
                <div className="flex space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      // Move selected ligands to docking
                      const selectedReadyLigands = ligands?.filter(l => 
                        l.preparation_status === 'completed' && 
                        selectedLigandIds.includes(l.id)
                      ) || [];
                      if (selectedReadyLigands.length > 0) {
                        // Update selected state for docking
                        selectedReadyLigands.forEach(ligand => {
                          updateLigandMutation.mutate({
                            id: ligand.id,
                            data: { selected: true }
                          });
                        });
                        toast({
                          title: "Success",
                          description: `${selectedReadyLigands.length} ligand(s) moved to docking`,
                        });
                      }
                    }}
                    disabled={selectedLigandIds.length === 0}
                  >
                    <ArrowRight className="h-4 w-4 mr-2" />
                    Move to Docking ({selectedLigandIds.length})
                  </Button>
                  {/* <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsJobFormOpen(true)}
                    disabled={selectedCount === 0}
                  >
                    <Play className="h-4 w-4 mr-2" />
                    Create Docking Job
                  </Button> */}
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={handleDeleteSelected}
                    disabled={selectedCount === 0}
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Delete Selected ({selectedCount})
                  </Button>
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {readyLigands.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  No ligands ready for docking
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">
                        <Checkbox
                          checked={selectedCount === sortedReadyLigands.length && sortedReadyLigands.length > 0}
                          onCheckedChange={handleSelectAll}
                        />
                      </TableHead>
                      <TableHead>Name {renderSortButton('name', readyLigandsSort, setReadyLigandsSort)}</TableHead>
                      <TableHead>Formula {renderSortButton('formula', readyLigandsSort, setReadyLigandsSort)}</TableHead>
                      <TableHead>MW {renderSortButton('mw', readyLigandsSort, setReadyLigandsSort)}</TableHead>
                      <TableHead>LogP {renderSortButton('logp', readyLigandsSort, setReadyLigandsSort)}</TableHead>
                      <TableHead>Lipinski {renderSortButton('lipinski', readyLigandsSort, setReadyLigandsSort)}</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                    <TableRow>
                        <TableHead></TableHead>
                        <TableHead>
                          <Input placeholder="Filter by name..." value={readyLigandsFilters.name} onChange={e => setReadyLigandsFilters(f => ({...f, name: e.target.value}))} />
                        </TableHead>
                        <TableHead>
                           <Input placeholder="Filter by formula..." value={readyLigandsFilters.formula} onChange={e => setReadyLigandsFilters(f => ({...f, formula: e.target.value}))} />
                        </TableHead>
                        <TableHead>
                          <div className="flex gap-1">
                            <Input type="number" placeholder="Min" value={readyLigandsFilters.mwMin} onChange={e => setReadyLigandsFilters(f => ({...f, mwMin: e.target.value}))} />
                            <Input type="number" placeholder="Max" value={readyLigandsFilters.mwMax} onChange={e => setReadyLigandsFilters(f => ({...f, mwMax: e.target.value}))} />
                          </div>
                        </TableHead>
                        <TableHead>
                          <div className="flex gap-1">
                            <Input type="number" placeholder="Min" value={readyLigandsFilters.logpMin} onChange={e => setReadyLigandsFilters(f => ({...f, logpMin: e.target.value}))} />
                            <Input type="number" placeholder="Max" value={readyLigandsFilters.logpMax} onChange={e => setReadyLigandsFilters(f => ({...f, logpMax: e.target.value}))} />
                          </div>
                        </TableHead>
                        <TableHead>
                          <Select 
                            value={readyLigandsFilters.lipinski || 'all'} 
                            onValueChange={val => setReadyLigandsFilters(f => ({...f, lipinski: val === 'all' ? '' : val}))}
                          >
                            <SelectTrigger><SelectValue placeholder="Filter..." /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="all">All</SelectItem>
                              <SelectItem value="Pass">Pass</SelectItem>
                              <SelectItem value="Fail">Fail</SelectItem>
                            </SelectContent>
                          </Select>
                        </TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedReadyLigands.map((ligand) => (
                      <TableRow key={ligand.id}>
                        <TableCell>
                          <Checkbox
                            checked={selectedLigandIds.includes(ligand.id)}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedLigandIds(prev => [...prev, ligand.id]);
                              } else {
                                setSelectedLigandIds(prev => prev.filter(id => id !== ligand.id));
                              }
                            }}
                          />
                        </TableCell>
                        <TableCell className="font-medium">{ligand.name}</TableCell>
                        <TableCell>{ligand.molecular_formula || 'N/A'}</TableCell>
                        <TableCell>{ligand.molecular_weight != null && !isNaN(Number(ligand.molecular_weight)) && <div>MW: {Number(ligand.molecular_weight).toFixed(2)}</div>}</TableCell>
                        <TableCell>{ligand.logp != null && !isNaN(Number(ligand.logp)) && <div>LogP: {Number(ligand.logp).toFixed(2)}</div>}</TableCell>
                        <TableCell>
                          <Badge variant={ligand.lipinski_compliant ? 'default' : 'destructive'}>
                            {ligand.lipinski_compliant ? 'Pass' : 'Fail'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex space-x-2">
                            <Button size="sm" variant="ghost" onClick={() => handleView3D(ligand)}>
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button 
                              size="sm" 
                              variant="ghost" 
                              onClick={() => checkAndDeleteLigand(ligand.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Viewer3DModal
        isOpen={isViewerOpen}
        onClose={() => setIsViewerOpen(false)}
        data={selectedLigandForViewer}
        type="ligand"
      />

      <JobCreationForm
        open={isJobFormOpen}
        onOpenChange={setIsJobFormOpen}
        selectedProteins={[]}
        selectedLigands={selectedLigandIds}
      />

      <Dialog open={!!confirmDelete} onOpenChange={v => !v && setConfirmDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Ligand</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            {confirmDelete?.hasDocking ? (
              <>
                <p className="text-red-600 font-semibold mb-2">
                  Warning: Deleting this ligand will also delete all associated docking results. This action cannot be undone.
                </p>
                <p>Are you sure you want to delete this ligand and all its docking results?</p>
              </>
            ) : (
              <p>Are you sure you want to delete this ligand?</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => {
              if (confirmDelete) {
                deleteLigandMutation.mutate({ id: confirmDelete.id, cascade: confirmDelete.hasDocking });
                setConfirmDelete(null);
              }
            }}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default LigandWorkflow;
