
import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { AlertCircle, Loader2, Plus, Upload, Database, Eye, Download, Trash2, CheckSquare, Square } from 'lucide-react';
import { useLigands, useCreateLigand, useDeleteLigand, useUpdateLigand, useFetchFromPubChem } from '@/hooks/useLigands';
import { useToast } from '@/hooks/use-toast';
import Viewer3DModal from '@/components/Viewer3DModal';

const LigandWorkflow = () => {
  const [activeTab, setActiveTab] = useState('input');
  const [pubchemId, setPubchemId] = useState('');
  const [ligandName, setLigandName] = useState('');
  const [smilesInput, setSmilesInput] = useState('');
  const [csvData, setCsvData] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedAll, setSelectedAll] = useState(false);
  const [viewer3DModal, setViewer3DModal] = useState<{ open: boolean; ligand?: any }>({ open: false });

  const { data: ligands = [] } = useLigands();
  const createLigand = useCreateLigand();
  const deleteLigand = useDeleteLigand();
  const updateLigand = useUpdateLigand();
  const fetchFromPubChem = useFetchFromPubChem();
  const { toast } = useToast();

  const handlePubChemFetch = async () => {
    if (!pubchemId.trim()) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please enter a PubChem CID",
      });
      return;
    }

    setIsLoading(true);
    try {
      await fetchFromPubChem.mutateAsync({
        cid: pubchemId,
        name: ligandName || undefined
      });
      setPubchemId('');
      setLigandName('');
    } catch (error) {
      console.error('PubChem fetch error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSmilesSubmit = async () => {
    if (!smilesInput.trim()) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please enter a SMILES string",
      });
      return;
    }

    setIsLoading(true);
    try {
      await createLigand.mutateAsync({
        name: ligandName || `SMILES Ligand ${Date.now()}`,
        smiles_string: smilesInput.trim(),
        preparation_status: 'pending',
        preparation_settings: {}
      });
      setSmilesInput('');
      setLigandName('');
    } catch (error) {
      console.error('SMILES creation error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCSVSubmit = async () => {
    if (!csvData.trim()) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please enter CSV data",
      });
      return;
    }

    setIsLoading(true);
    try {
      const lines = csvData.trim().split('\n');
      const header = lines[0].toLowerCase();
      
      if (!header.includes('smiles')) {
        throw new Error('CSV must contain a SMILES column');
      }

      const smilesIndex = header.split(',').findIndex(col => col.trim().includes('smiles'));
      const nameIndex = header.split(',').findIndex(col => col.trim().includes('name'));

      const ligandPromises = lines.slice(1).map(async (line, index) => {
        const columns = line.split(',');
        const smiles = columns[smilesIndex]?.trim();
        const name = nameIndex >= 0 ? columns[nameIndex]?.trim() : `CSV Ligand ${index + 1}`;

        if (smiles) {
          return createLigand.mutateAsync({
            name: name || `CSV Ligand ${index + 1}`,
            smiles_string: smiles,
            preparation_status: 'pending',
            preparation_settings: {}
          });
        }
      });

      await Promise.all(ligandPromises.filter(Boolean));
      setCsvData('');
      toast({
        title: "Success",
        description: `${ligandPromises.length} ligands imported from CSV`,
      });
    } catch (error) {
      console.error('CSV import error:', error);
      toast({
        variant: "destructive",
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to import CSV data",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectAll = () => {
    const newSelectedAll = !selectedAll;
    setSelectedAll(newSelectedAll);
    
    ligands.forEach(ligand => {
      if (ligand.preparation_status === 'completed') {
        updateLigand.mutate({
          id: ligand.id,
          data: { selected: newSelectedAll }
        });
      }
    });
  };

  const handleSelectLigand = (ligandId: string, selected: boolean) => {
    updateLigand.mutate({
      id: ligandId,
      data: { selected }
    });
  };

  const handleDeleteSelected = async () => {
    const selectedLigands = ligands.filter(l => l.selected && l.preparation_status === 'completed');
    
    if (selectedLigands.length === 0) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "No ligands selected for deletion",
      });
      return;
    }

    try {
      await Promise.all(selectedLigands.map(ligand => 
        deleteLigand.mutateAsync(ligand.id)
      ));
      setSelectedAll(false);
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to delete some ligands",
      });
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-green-100 text-green-700';
      case 'processing': return 'bg-yellow-100 text-yellow-700';
      case 'failed': return 'bg-red-100 text-red-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const readyLigands = ligands.filter(l => l.preparation_status === 'completed');

  return (
    <div className="space-y-6">
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="input">Ligand Input</TabsTrigger>
          <TabsTrigger value="ready">Ready for Docking</TabsTrigger>
        </TabsList>

        <TabsContent value="input" className="space-y-6">
          {/* PubChem Input */}
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center">
                <Database className="h-5 w-5 mr-2 text-purple-600" />
                PubChem Database
              </CardTitle>
              <CardDescription>
                Fetch ligands directly from PubChem using CID
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                  <Label htmlFor="ligand-name">Ligand Name (Optional)</Label>
                  <Input
                    id="ligand-name"
                    value={ligandName}
                    onChange={(e) => setLigandName(e.target.value)}
                    placeholder="Custom ligand name"
                  />
                </div>
              </div>
              
              <Button 
                onClick={handlePubChemFetch} 
                disabled={isLoading || !pubchemId.trim()}
                className="w-full"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Fetching from PubChem...
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4 mr-2" />
                    Fetch from PubChem
                  </>
                )}
              </Button>
            </CardContent>
          </Card>

          {/* SMILES Input */}
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle>SMILES String Input</CardTitle>
              <CardDescription>
                Enter SMILES notation for molecular structure
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="smiles-input">SMILES String</Label>
                <Input
                  id="smiles-input"
                  value={smilesInput}
                  onChange={(e) => setSmilesInput(e.target.value)}
                  placeholder="e.g., CCO (ethanol)"
                />
              </div>
              
              <Button 
                onClick={handleSmilesSubmit} 
                disabled={isLoading || !smilesInput.trim()}
                className="w-full"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Processing SMILES...
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4 mr-2" />
                    Add SMILES Ligand
                  </>
                )}
              </Button>
            </CardContent>
          </Card>

          {/* CSV/Excel Input */}
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center">
                <Upload className="h-5 w-5 mr-2 text-blue-600" />
                CSV/Excel Data
              </CardTitle>
              <CardDescription>
                Paste CSV data with SMILES column for batch import
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="csv-data">CSV Data</Label>
                <Textarea
                  id="csv-data"
                  value={csvData}
                  onChange={(e) => setCsvData(e.target.value)}
                  placeholder="name,smiles&#10;Aspirin,CC(=O)OC1=CC=CC=C1C(=O)O&#10;Caffeine,CN1C=NC2=C1C(=O)N(C(=O)N2C)C"
                  rows={6}
                />
              </div>
              
              <Button 
                onClick={handleCSVSubmit} 
                disabled={isLoading || !csvData.trim()}
                className="w-full"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Importing CSV...
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4 mr-2" />
                    Import from CSV
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ready" className="space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span className="flex items-center">
                  <CheckSquare className="h-5 w-5 mr-2 text-green-600" />
                  Ready for Docking ({readyLigands.length})
                </span>
                <div className="flex items-center space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSelectAll}
                  >
                    {selectedAll ? (
                      <>
                        <Square className="h-4 w-4 mr-2" />
                        Unselect All
                      </>
                    ) : (
                      <>
                        <CheckSquare className="h-4 w-4 mr-2" />
                        Select All
                      </>
                    )}
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={handleDeleteSelected}
                    disabled={!ligands.some(l => l.selected)}
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Delete Selected
                  </Button>
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {readyLigands.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  No ligands ready for docking yet. Process some ligands first.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-slate-200">
                        <th className="text-left py-3 px-2 font-medium text-slate-600">Select</th>
                        <th className="text-left py-3 px-2 font-medium text-slate-600">Ligand</th>
                        <th className="text-left py-3 px-2 font-medium text-slate-600">MW</th>
                        <th className="text-left py-3 px-2 font-medium text-slate-600">LogP</th>
                        <th className="text-left py-3 px-2 font-medium text-slate-600">Lipinski</th>
                        <th className="text-left py-3 px-2 font-medium text-slate-600">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {readyLigands.map((ligand) => (
                        <tr key={ligand.id} className="border-b border-slate-100 hover:bg-purple-50/50">
                          <td className="py-3 px-2">
                            <Checkbox
                              checked={ligand.selected || false}
                              onCheckedChange={(checked) => 
                                handleSelectLigand(ligand.id, checked as boolean)
                              }
                            />
                          </td>
                          <td className="py-3 px-2">
                            <div>
                              <p className="font-medium text-slate-800">{ligand.name}</p>
                              <p className="text-sm text-slate-500 font-mono">
                                {ligand.smiles_string?.substring(0, 30)}
                                {ligand.smiles_string && ligand.smiles_string.length > 30 ? '...' : ''}
                              </p>
                            </div>
                          </td>
                          <td className="py-3 px-2 text-slate-700">
                            {ligand.molecular_weight ? `${ligand.molecular_weight.toFixed(1)}` : 'N/A'}
                          </td>
                          <td className="py-3 px-2 text-slate-700">
                            {ligand.logp ? ligand.logp.toFixed(2) : 'N/A'}
                          </td>
                          <td className="py-3 px-2">
                            <Badge className={ligand.lipinski_compliant ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}>
                              {ligand.lipinski_compliant ? 'Pass' : 'Fail'}
                            </Badge>
                          </td>
                          <td className="py-3 px-2">
                            <div className="flex space-x-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 w-8 p-0"
                                onClick={() => setViewer3DModal({ open: true, ligand })}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 w-8 p-0"
                              >
                                <Download className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 w-8 p-0 text-red-600 hover:text-red-700"
                                onClick={() => deleteLigand.mutate(ligand.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Viewer3DModal
        open={viewer3DModal.open}
        onOpenChange={(open) => setViewer3DModal({ open })}
        data={viewer3DModal.ligand}
        type="ligand"
      />
    </div>
  );
};

export default LigandWorkflow;
