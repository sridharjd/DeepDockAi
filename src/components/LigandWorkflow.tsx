import React, { useState, useCallback } from 'react';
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
import { Trash2, Download, Search, Upload, Plus, Eye, Settings, Play } from 'lucide-react';
import { useLigands, useCreateLigand, useUpdateLigand, useDeleteLigand, useFetchFromPubChem } from '@/hooks/useLigands';
import { useToast } from '@/hooks/use-toast';
import Papa from 'papaparse';
import Viewer3DModal from './Viewer3DModal';
import JobCreationForm from './JobCreationForm';

const LigandWorkflow = () => {
  const { data: ligands = [], isLoading } = useLigands();
  const createLigandMutation = useCreateLigand();
  const updateLigandMutation = useUpdateLigand();
  const deleteLigandMutation = useDeleteLigand();
  const fetchFromPubChemMutation = useFetchFromPubChem();
  const { toast } = useToast();

  const [inputMethod, setInputMethod] = useState<'pubchem' | 'smiles' | 'csv' | 'upload'>('pubchem');
  const [pubchemId, setPubchemId] = useState('');
  const [smilesInput, setSmilesInput] = useState('');
  const [ligandName, setLigandName] = useState('');
  const [csvData, setCsvData] = useState<any[]>([]);
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  const [selectedLigandForViewer, setSelectedLigandForViewer] = useState<any>(null);
  const [isJobFormOpen, setIsJobFormOpen] = useState(false);
  const [selectedLigands, setSelectedLigands] = useState<string[]>([]);

  const handleCreateLigand = useCallback(async () => {
    try {
      if (inputMethod === 'pubchem' && pubchemId) {
        await fetchFromPubChemMutation.mutateAsync({
          cid: pubchemId,
          name: ligandName || `PubChem_${pubchemId}`
        });
        setPubchemId('');
        setLigandName('');
      } else if (inputMethod === 'smiles' && smilesInput) {
        const ligandData = {
          name: ligandName || 'Custom_SMILES',
          smiles_string: smilesInput,
          preparation_status: 'pending' as const,
          preparation_settings: {}
        };
        await createLigandMutation.mutateAsync(ligandData);
        setSmilesInput('');
        setLigandName('');
      }
    } catch (error) {
      console.error('Create ligand error:', error);
    }
  }, [inputMethod, pubchemId, smilesInput, ligandName, fetchFromPubChemMutation, createLigandMutation]);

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
        const ligandData = {
          name: row.name || 'CSV_Ligand',
          smiles_string: row.smiles || row.SMILES,
          pubchem_id: row.pubchem_id || row.cid,
          preparation_status: 'pending' as const,
          preparation_settings: {}
        };
        await createLigandMutation.mutateAsync(ligandData);
      } catch (error) {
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
      setSelectedLigands(readyLigands.map(l => l.id));
      
      // Update all ready ligands to selected state
      readyLigands.forEach(ligand => {
        updateLigandMutation.mutate({
          id: ligand.id,
          data: { selected: true }
        });
      });
    } else {
      setSelectedLigands([]);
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
    updateLigandMutation.mutate({
      id: ligandId,
      data: { selected: checked }
    });
    
    if (checked) {
      setSelectedLigands(prev => [...prev, ligandId]);
    } else {
      setSelectedLigands(prev => prev.filter(id => id !== ligandId));
    }
  }, [updateLigandMutation]);

  const handleDeleteSelected = useCallback(() => {
    selectedLigands.forEach(id => {
      deleteLigandMutation.mutate(id);
    });
    setSelectedLigands([]);
  }, [selectedLigands, deleteLigandMutation]);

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
  const selectedCount = readyLigands.filter(l => l.selected).length;

  return (
    <div className="space-y-6">
      <Tabs defaultValue="input" className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="input">Ligand Input</TabsTrigger>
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
                  </div>
                  {csvData.length > 0 && (
                    <div>
                      <p className="text-sm text-gray-600 mb-2">
                        Found {csvData.length} ligands in CSV
                      </p>
                      <Button onClick={handleProcessCsv}>
                        <Upload className="h-4 w-4 mr-2" />
                        Process CSV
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
                      <TableHead>Name</TableHead>
                      <TableHead>Source</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Properties</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ligands.map((ligand) => (
                      <TableRow key={ligand.id}>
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
                              onClick={() => deleteLigandMutation.mutate(ligand.id)}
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

        <TabsContent value="ready" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>Ready for Docking</span>
                <div className="flex space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsJobFormOpen(true)}
                    disabled={selectedCount === 0}
                  >
                    <Play className="h-4 w-4 mr-2" />
                    Create Docking Job
                  </Button>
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
                          checked={selectedCount === readyLigands.length && readyLigands.length > 0}
                          onCheckedChange={handleSelectAll}
                        />
                      </TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Formula</TableHead>
                      <TableHead>MW</TableHead>
                      <TableHead>LogP</TableHead>
                      <TableHead>Lipinski</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {readyLigands.map((ligand) => (
                      <TableRow key={ligand.id}>
                        <TableCell>
                          <Checkbox
                            checked={ligand.selected || false}
                            onCheckedChange={(checked) => handleSelectLigand(ligand.id, checked as boolean)}
                          />
                        </TableCell>
                        <TableCell className="font-medium">{ligand.name}</TableCell>
                        <TableCell>{ligand.molecular_formula || 'N/A'}</TableCell>
                        <TableCell>{ligand.molecular_weight?.toFixed(1) || 'N/A'}</TableCell>
                        <TableCell>{ligand.logp?.toFixed(1) || 'N/A'}</TableCell>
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
                              onClick={() => deleteLigandMutation.mutate(ligand.id)}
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
        selectedLigands={selectedLigands}
      />
    </div>
  );
};

export default LigandWorkflow;
