
import React, { useState, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Upload, Plus, Eye, Download, Trash2, FileText, Database, Beaker, CheckCircle } from 'lucide-react';
import { useLigands, useCreateLigand, useFetchFromPubChem, useProcessLigands, useUpdateLigand, useDeleteLigand } from '@/hooks/useLigands';
import { useToast } from '@/hooks/use-toast';
import Viewer3DModal from '@/components/Viewer3DModal';

const LigandWorkflow = () => {
  const [activeTab, setActiveTab] = useState('get');
  const [pubchemId, setPubchemId] = useState('');
  const [ligandName, setLigandName] = useState('');
  const [smilesInput, setSmilesInput] = useState('');
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [selectedLigandIds, setSelectedLigandIds] = useState<string[]>([]);
  const [preparationSettings, setPreparationSettings] = useState({
    calculate_properties: true,
    generate_conformers: true,
    optimize_geometry: true,
    assign_charges: true,
    ph: 7.4,
    max_conformers: 10
  });
  const [viewer3DOpen, setViewer3DOpen] = useState(false);
  const [selectedLigandForView, setSelectedLigandForView] = useState<any>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  
  const { data: ligands = [], isLoading: ligandsLoading, refetch: refetchLigands } = useLigands();
  const createLigandMutation = useCreateLigand();
  const fetchFromPubChemMutation = useFetchFromPubChem();
  const processLigandsMutation = useProcessLigands();
  const updateLigandMutation = useUpdateLigand();
  const deleteLigandMutation = useDeleteLigand();

  const handlePubChemFetch = async () => {
    if (!pubchemId.trim()) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please enter a PubChem CID",
      });
      return;
    }

    try {
      await fetchFromPubChemMutation.mutateAsync({
        cid: pubchemId.trim(),
        name: ligandName || undefined
      });
      setPubchemId('');
      setLigandName('');
    } catch (error) {
      console.error('PubChem fetch error:', error);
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

    try {
      await createLigandMutation.mutateAsync({
        name: ligandName || `SMILES_${Date.now()}`,
        smiles_string: smilesInput.trim(),
        preparation_status: 'pending',
        preparation_settings: preparationSettings
      });
      setSmilesInput('');
      setLigandName('');
    } catch (error) {
      console.error('SMILES submission error:', error);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setCsvFile(file);
    
    try {
      const text = await file.text();
      const lines = text.split('\n').filter(line => line.trim());
      
      if (lines.length === 0) {
        toast({
          variant: "destructive",
          title: "Error",
          description: "File is empty",
        });
        return;
      }

      const ligandPromises = lines.map(async (line, index) => {
        const smiles = line.trim();
        if (!smiles) return;

        return createLigandMutation.mutateAsync({
          name: `CSV_Ligand_${index + 1}`,
          smiles_string: smiles,
          preparation_status: 'pending',
          preparation_settings: preparationSettings
        });
      });

      await Promise.allSettled(ligandPromises);
      
      toast({
        title: "Success",
        description: `Processed ${lines.length} SMILES from file`,
      });
      
      setCsvFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (error) {
      console.error('File upload error:', error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to process file",
      });
    }
  };

  const downloadSampleCSV = () => {
    const sampleData = [
      'CCO',
      'CC(=O)OC1=CC=CC=C1C(=O)O',
      'CN1C=NC2=C1C(=O)N(C(=O)N2C)C',
      'CC1=CC=C(C=C1)C(C)C(=O)O'
    ].join('\n');
    
    const blob = new Blob([sampleData], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample_smiles.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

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
      await processLigandsMutation.mutateAsync({
        ligand_ids: selectedLigandIds,
        preparation_settings: preparationSettings
      });
      setSelectedLigandIds([]);
    } catch (error) {
      console.error('Ligand preparation error:', error);
    }
  };

  const handleViewLigand = (ligand: any) => {
    setSelectedLigandForView(ligand);
    setViewer3DOpen(true);
  };

  const handleDeleteLigand = async (id: string) => {
    try {
      await deleteLigandMutation.mutateAsync(id);
    } catch (error) {
      console.error('Delete ligand error:', error);
    }
  };

  const libraryLigands = ligands.filter(l => l.preparation_status === 'pending');
  const readyLigands = ligands.filter(l => l.preparation_status === 'completed');

  return (
    <div className="space-y-6">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="get">Get Ligands</TabsTrigger>
          <TabsTrigger value="library">Library ({libraryLigands.length})</TabsTrigger>
          <TabsTrigger value="prepare">Prepare</TabsTrigger>
          <TabsTrigger value="ready">Ready for Docking ({readyLigands.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="get" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* PubChem Search */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Database className="h-5 w-5 mr-2 text-blue-600" />
                  PubChem Database
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="pubchem-id">PubChem CID</Label>
                  <Input
                    id="pubchem-id"
                    value={pubchemId}
                    onChange={(e) => setPubchemId(e.target.value)}
                    placeholder="Enter PubChem CID (e.g., 2244)"
                  />
                </div>
                <div>
                  <Label htmlFor="ligand-name">Ligand Name (Optional)</Label>
                  <Input
                    id="ligand-name"
                    value={ligandName}
                    onChange={(e) => setLigandName(e.target.value)}
                    placeholder="Enter custom name"
                  />
                </div>
                <Button 
                  onClick={handlePubChemFetch}
                  disabled={fetchFromPubChemMutation.isPending}
                  className="w-full"
                >
                  {fetchFromPubChemMutation.isPending ? 'Fetching...' : 'Fetch from PubChem'}
                </Button>
              </CardContent>
            </Card>

            {/* SMILES Input */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Beaker className="h-5 w-5 mr-2 text-purple-600" />
                  SMILES Input
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="smiles-input">SMILES String</Label>
                  <Textarea
                    id="smiles-input"
                    value={smilesInput}
                    onChange={(e) => setSmilesInput(e.target.value)}
                    placeholder="Enter SMILES string (e.g., CCO)"
                    className="min-h-[100px]"
                  />
                </div>
                <div>
                  <Label htmlFor="smiles-name">Ligand Name (Optional)</Label>
                  <Input
                    id="smiles-name"
                    value={ligandName}
                    onChange={(e) => setLigandName(e.target.value)}
                    placeholder="Enter custom name"
                  />
                </div>
                <Button 
                  onClick={handleSmilesSubmit}
                  disabled={createLigandMutation.isPending}
                  className="w-full"
                >
                  {createLigandMutation.isPending ? 'Adding...' : 'Add Ligand'}
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* CSV Upload */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <Upload className="h-5 w-5 mr-2 text-green-600" />
                Bulk Upload
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center space-x-4">
                <Input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleFileUpload}
                  className="flex-1"
                />
                <Button variant="outline" onClick={downloadSampleCSV}>
                  <FileText className="h-4 w-4 mr-2" />
                  Sample CSV
                </Button>
              </div>
              <p className="text-sm text-gray-500">
                Upload a CSV/TXT file with one SMILES string per line. Properties will be calculated automatically using RDKit.
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="library" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Ligand Library</CardTitle>
            </CardHeader>
            <CardContent>
              {libraryLigands.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  No ligands in library. Add ligands from the "Get Ligands" tab.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">
                        <Checkbox
                          checked={selectedLigandIds.length === libraryLigands.length}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setSelectedLigandIds(libraryLigands.map(l => l.id));
                            } else {
                              setSelectedLigandIds([]);
                            }
                          }}
                        />
                      </TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>SMILES</TableHead>
                      <TableHead>Properties</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {libraryLigands.map((ligand) => (
                      <TableRow key={ligand.id}>
                        <TableCell>
                          <Checkbox
                            checked={selectedLigandIds.includes(ligand.id)}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedLigandIds([...selectedLigandIds, ligand.id]);
                              } else {
                                setSelectedLigandIds(selectedLigandIds.filter(id => id !== ligand.id));
                              }
                            }}
                          />
                        </TableCell>
                        <TableCell className="font-medium">{ligand.name}</TableCell>
                        <TableCell className="font-mono text-sm max-w-xs truncate">
                          {ligand.smiles_string}
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1 text-xs">
                            {ligand.molecular_weight && <div>MW: {ligand.molecular_weight.toFixed(2)}</div>}
                            {ligand.logp && <div>LogP: {ligand.logp.toFixed(2)}</div>}
                            {ligand.hbd !== null && <div>HBD: {ligand.hbd}</div>}
                            {ligand.hba !== null && <div>HBA: {ligand.hba}</div>}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex space-x-2">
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
              <CardTitle>Ready for Docking</CardTitle>
            </CardHeader>
            <CardContent>
              {readyLigands.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  No ligands ready for docking. Prepare ligands from the "Prepare" tab.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>SMILES</TableHead>
                      <TableHead>Properties</TableHead>
                      <TableHead>Lipinski</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {readyLigands.map((ligand) => (
                      <TableRow key={ligand.id}>
                        <TableCell className="font-medium">{ligand.name}</TableCell>
                        <TableCell className="font-mono text-sm max-w-xs truncate">
                          {ligand.smiles_string}
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1 text-xs">
                            {ligand.molecular_weight && <div>MW: {ligand.molecular_weight.toFixed(2)}</div>}
                            {ligand.logp && <div>LogP: {ligand.logp.toFixed(2)}</div>}
                            {ligand.hbd !== null && <div>HBD: {ligand.hbd}</div>}
                            {ligand.hba !== null && <div>HBA: {ligand.hba}</div>}
                            {ligand.rotatable_bonds !== null && <div>RotB: {ligand.rotatable_bonds}</div>}
                            {ligand.tpsa && <div>TPSA: {ligand.tpsa.toFixed(2)}</div>}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={ligand.lipinski_compliant ? "default" : "destructive"}>
                            {ligand.lipinski_compliant ? "Pass" : "Fail"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex space-x-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleViewLigand(ligand)}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                // Handle download
                              }}
                            >
                              <Download className="h-4 w-4" />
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
        isOpen={viewer3DOpen}
        onClose={() => setViewer3DOpen(false)}
        structureType="ligand"
        itemId={selectedLigandForView?.id || ''}
        itemName={selectedLigandForView?.name || ''}
        smilesString={selectedLigandForView?.smiles_string}
      />
    </div>
  );
};

export default LigandWorkflow;
