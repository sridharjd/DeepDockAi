
import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { Upload, Database, Filter, Atom, CheckCircle, Play, Loader2 } from 'lucide-react';
import { useLigands, useCreateLigand, useFetchFromPubChem, useProcessLigands } from '@/hooks/useLigands';
import { useToast } from '@/hooks/use-toast';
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
  const [activeTab, setActiveTab] = useState('upload');
  const [uploadedLigands, setUploadedLigands] = useState<UploadedLigand[]>([]);
  const [pubchemId, setPubchemId] = useState('');
  const [smilesString, setSmilesString] = useState('');
  const [ligandName, setLigandName] = useState('');
  const [selectedLigands, setSelectedLigands] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);

  const { data: ligands, isLoading: ligandsLoading } = useLigands();
  const createLigand = useCreateLigand();
  const fetchFromPubChem = useFetchFromPubChem();
  const processLigands = useProcessLigands();
  const { toast } = useToast();

  const handleFileUpload = (file: File) => {
    // Parse CSV/Excel file for ligands
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const lines = text.split('\n');
      const newLigands: UploadedLigand[] = [];
      
      lines.slice(1).forEach((line, index) => {
        const [name, cid, smiles] = line.split(',').map(s => s.trim());
        if (name) {
          newLigands.push({
            name,
            pubchem_id: cid || undefined,
            smiles_string: smiles || undefined,
            source: 'file'
          });
        }
      });
      
      setUploadedLigands(prev => [...prev, ...newLigands]);
      setShowFilters(true);
      toast({
        title: "Success",
        description: `Uploaded ${newLigands.length} ligands`,
      });
    };
    reader.readAsText(file);
  };

  const handlePubChemFetch = async () => {
    if (!pubchemId.trim()) return;
    
    try {
      await fetchFromPubChem.mutateAsync({
        cid: pubchemId.trim(),
        name: ligandName.trim() || undefined
      });
      
      const newLigand: UploadedLigand = {
        name: ligandName.trim() || `PubChem CID ${pubchemId}`,
        pubchem_id: pubchemId.trim(),
        source: 'pubchem'
      };
      
      setUploadedLigands(prev => [...prev, newLigand]);
      setShowFilters(true);
      setPubchemId('');
      setLigandName('');
    } catch (error) {
      console.error('PubChem fetch error:', error);
    }
  };

  const handleSmilesAdd = () => {
    if (!smilesString.trim() || !ligandName.trim()) return;
    
    const newLigand: UploadedLigand = {
      name: ligandName.trim(),
      smiles_string: smilesString.trim(),
      source: 'smiles'
    };
    
    setUploadedLigands(prev => [...prev, newLigand]);
    setShowFilters(true);
    setSmilesString('');
    setLigandName('');
    
    toast({
      title: "Success",
      description: "SMILES ligand added",
    });
  };

  const handleCreateAllLigands = async () => {
    for (const ligand of uploadedLigands) {
      try {
        await createLigand.mutateAsync({
          name: ligand.name,
          pubchem_id: ligand.pubchem_id,
          smiles_string: ligand.smiles_string,
          preparation_status: 'pending',
          preparation_settings: {}
        });
      } catch (error) {
        console.error('Error creating ligand:', error);
      }
    }
    setUploadedLigands([]);
    setActiveTab('prepare');
  };

  const handleStartPreparation = () => {
    if (selectedLigands.length === 0) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please select ligands to prepare",
      });
      return;
    }

    processLigands.mutate({
      ligand_ids: selectedLigands,
      filters: {} // Will be populated from MolecularFilters component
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
        {/* Main Content */}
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
                  {/* File Upload */}
                  <div>
                    <h3 className="text-lg font-semibold mb-3">Bulk Upload from File</h3>
                    <FileUploader 
                      acceptedTypes=".csv,.xlsx"
                      title="Upload Ligand Data"
                      description="CSV with columns: Name, PubChem_CID, SMILES"
                      onFileUpload={handleFileUpload}
                    />
                  </div>

                  {/* PubChem Fetch */}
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

                  {/* SMILES Input */}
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

                  {/* Uploaded Ligands Preview */}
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
                      <div className="max-h-48 overflow-y-auto">
                        {uploadedLigands.map((ligand, index) => (
                          <div key={index} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg mb-2">
                            <div>
                              <p className="font-medium">{ligand.name}</p>
                              <p className="text-sm text-gray-500">
                                {ligand.pubchem_id && `CID: ${ligand.pubchem_id}`}
                                {ligand.smiles_string && `SMILES: ${ligand.smiles_string.substring(0, 30)}...`}
                              </p>
                            </div>
                            <Badge variant="secondary">{ligand.source}</Badge>
                          </div>
                        ))}
                      </div>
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

        {/* Sidebar */}
        <div className="space-y-6">
          {showFilters && (
            <MolecularFilters />
          )}
          
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="text-lg">Preparation Settings</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Output Format</Label>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="secondary" className="cursor-pointer">SDF</Badge>
                  <Badge variant="outline" className="cursor-pointer">MOL2</Badge>
                  <Badge variant="outline" className="cursor-pointer">PDBQT</Badge>
                </div>
              </div>
              
              <div className="space-y-3">
                <div className="flex items-center space-x-2">
                  <input type="checkbox" id="conformers" defaultChecked />
                  <label htmlFor="conformers" className="text-sm">Generate 3D conformers</label>
                </div>
                
                <div className="flex items-center space-x-2">
                  <input type="checkbox" id="hydrogens" defaultChecked />
                  <label htmlFor="hydrogens" className="text-sm">Add hydrogens</label>
                </div>
                
                <div className="flex items-center space-x-2">
                  <input type="checkbox" id="charges" defaultChecked />
                  <label htmlFor="charges" className="text-sm">Assign partial charges</label>
                </div>
                
                <div className="flex items-center space-x-2">
                  <input type="checkbox" id="optimize" />
                  <label htmlFor="optimize" className="text-sm">Energy minimization</label>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="text-lg">Status Overview</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">Uploaded:</span>
                <Badge variant="secondary">{uploadedLigands.length}</Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">Pending:</span>
                <Badge variant="outline">{pendingLigands.length}</Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">Ready:</span>
                <Badge variant="secondary" className="bg-green-100 text-green-700">{readyLigands.length}</Badge>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default LigandWorkflow;
