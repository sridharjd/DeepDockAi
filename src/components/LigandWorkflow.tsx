import React, { useState, useEffect } from 'react';
import { io, Socket } from 'socket.io-client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { AlertCircle, Upload, Search, Beaker, Download, Trash2, Filter, CheckCircle, XCircle, Clock, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useLigands, useCreateLigand, useDeleteLigand, useFetchFromPubChem, useProcessLigands, useCalculateMolecularProperties } from '@/hooks/useLigands';
import FileUploader from '@/components/FileUploader';
import LigandTable from '@/components/LigandTable';
import LigandVisualization from '@/components/LigandVisualization';
import MolecularFilters from '@/components/MolecularFilters';

const LigandWorkflow = () => {
  const { toast } = useToast();
  const { data: ligands = [], isLoading, refetch } = useLigands();
  const createLigand = useCreateLigand();
  const fetchFromPubChem = useFetchFromPubChem();
  const processLigands = useProcessLigands();
  const calculateProperties = useCalculateMolecularProperties();
  const deleteLigand = useDeleteLigand();

  // States
  const [selectedTab, setSelectedTab] = useState('file');
  const [file, setFile] = useState<File | null>(null);
  const [pubchemCid, setPubchemCid] = useState('');
  const [ligandName, setLigandName] = useState('');
  const [smilesString, setSmilesString] = useState('');
  const [selectedLigands, setSelectedLigands] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [selectedLigandForView, setSelectedLigandForView] = useState<Ligand | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);

  // Filter states
  const [filters, setFilters] = useState({
    mw_min: 0,
    mw_max: 1000,
    logp_min: -5,
    logp_max: 5,
    hbd_max: 10,
    hba_max: 10,
    rotatable_bonds_max: 15,
    lipinski_compliant: false
  });

  // Preparation settings
  const [preparationSettings, setPreparationSettings] = useState({
    remove_water: true,
    add_hydrogens: true,
    assign_charges: true,
    ph: 7.4,
    remove_heteroatoms: false,
    optimize_geometry: true,
    output_format: 'PDBQT'
  });

  // Socket.IO connection
  useEffect(() => {
    const newSocket = socketIo(import.meta.env.VITE_API_URL?.replace('/api', '') || 'http://localhost:5000');
    setSocket(newSocket);

    newSocket.on('connect', () => {
      console.log('Connected to server');
    });

    newSocket.on('ligandStatusUpdate', (data) => {
      toast({
        title: "Ligand Status Update",
        description: `Ligand ${data.ligand_id}: ${data.status}`,
      });
      refetch();
    });

    return () => {
      newSocket.disconnect();
    };
  }, [toast, refetch]);

  // File upload handler
  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    if (selectedFile) {
      const allowedTypes = ['.sdf', '.mol', '.mol2', '.smi', '.smiles'];
      const fileExtension = selectedFile.name.toLowerCase().slice(selectedFile.name.lastIndexOf('.'));
      
      if (allowedTypes.includes(fileExtension)) {
        setFile(selectedFile);
        setLigandName(selectedFile.name.split('.')[0]);
        
        // If it's a SMILES file, read the content
        if (fileExtension === '.smi' || fileExtension === '.smiles') {
          const reader = new FileReader();
          reader.onload = (e) => {
            const content = e.target?.result as string;
            setSmilesString(content.trim().split('\n')[0]); // Take first line
          };
          reader.readAsText(selectedFile);
        }
      } else {
        toast({
          variant: "destructive",
          title: "Invalid file type",
          description: "Please upload SDF, MOL, MOL2, SMI, or SMILES files only.",
        });
      }
    }
  };

  // Create ligand from file
  const handleCreateFromFile = async () => {
    if (!file || !ligandName) {
      toast({
        variant: "destructive",
        title: "Missing information",
        description: "Please select a file and provide a name.",
      });
      return;
    }

    try {
      const reader = new FileReader();
      reader.onload = async (e) => {
        const content = e.target?.result as string;
        let smiles = smilesString;
        
        // Extract SMILES if not already provided
        if (!smiles && (file.name.endsWith('.smi') || file.name.endsWith('.smiles'))) {
          smiles = content.trim().split('\n')[0];
        }

        await createLigand.mutateAsync({
          name: ligandName,
          smiles_string: smiles,
          structure_file_path: file.name,
          preparation_status: 'pending',
          preparation_settings: {}
        });

        // Reset form
        setFile(null);
        setLigandName('');
        setSmilesString('');
      };
      reader.readAsText(file);
    } catch (error) {
      console.error('Error creating ligand from file:', error);
    }
  };

  // Fetch from PubChem
  const handleFetchFromPubChem = async () => {
    if (!pubchemCid) {
      toast({
        variant: "destructive",
        title: "Missing CID",
        description: "Please enter a PubChem CID.",
      });
      return;
    }

    try {
      const data = await fetchFromPubChem.mutateAsync({ 
        cid: pubchemCid, 
        name: ligandName || `PubChem CID ${pubchemCid}` 
      });
      
      await createLigand.mutateAsync({
        ...data,
        name: ligandName || data.name,
        preparation_status: 'pending',
        preparation_settings: {}
      });

      // Reset form
      setPubchemCid('');
      setLigandName('');
    } catch (error) {
      console.error('Error fetching from PubChem:', error);
    }
  };

  // Create from SMILES
  const handleCreateFromSmiles = async () => {
    if (!smilesString || !ligandName) {
      toast({
        variant: "destructive",
        title: "Missing information",
        description: "Please provide both SMILES string and ligand name.",
      });
      return;
    }

    try {
      await createLigand.mutateAsync({
        name: ligandName,
        smiles_string: smilesString,
        preparation_status: 'pending',
        preparation_settings: {}
      });

      // Reset form
      setSmilesString('');
      setLigandName('');
    } catch (error) {
      console.error('Error creating ligand from SMILES:', error);
    }
  };

  // Calculate molecular properties
  const handleCalculateProperties = async () => {
    if (selectedLigands.length === 0) {
      toast({
        variant: "destructive",
        title: "No ligands selected",
        description: "Please select ligands to calculate properties.",
      });
      return;
    }

    try {
      const response = await calculateProperties.mutateAsync(selectedLigands);
      console.log('Properties calculation response:', response);
      
      if (response && typeof response === 'object' && 'results' in response) {
        const typedResponse = response as { results: any[]; errors: any[] };
        toast({
          title: "Properties Calculated",
          description: `Successfully calculated properties for ${typedResponse.results.length} ligands.`,
        });
        if (typedResponse.errors && typedResponse.errors.length > 0) {
          typedResponse.errors.forEach((error: any) => {
            toast({
              variant: "destructive",
              title: "Calculation Error",
              description: `Ligand ${error.ligand_id}: ${error.error}`,
            });
          });
        }
      }
    } catch (error) {
      console.error('Error calculating properties:', error);
    }
  };

  // Apply molecular filters
  const handleApplyFilters = () => {
    const filteredLigands = ligands.filter((ligand) => {
      if (filters.mw_min && ligand.molecular_weight && ligand.molecular_weight < filters.mw_min) return false;
      if (filters.mw_max && ligand.molecular_weight && ligand.molecular_weight > filters.mw_max) return false;
      if (filters.logp_min && ligand.logp && ligand.logp < filters.logp_min) return false;
      if (filters.logp_max && ligand.logp && ligand.logp > filters.logp_max) return false;
      if (filters.hbd_max && ligand.hbd && ligand.hbd > filters.hbd_max) return false;
      if (filters.hba_max && ligand.hba && ligand.hba > filters.hba_max) return false;
      if (filters.rotatable_bonds_max && ligand.rotatable_bonds && ligand.rotatable_bonds > filters.rotatable_bonds_max) return false;
      if (filters.lipinski_compliant && !ligand.lipinski_compliant) return false;
      return true;
    });

    const filteredIds = filteredLigands.map(ligand => ligand.id);
    setSelectedLigands(filteredIds);
    
    toast({
      title: "Filters Applied",
      description: `${filteredLigands.length} ligands match the criteria.`,
    });
  };

  // Prepare ligands for docking
  const handlePrepareLigands = async () => {
    if (selectedLigands.length === 0) {
      toast({
        variant: "destructive",
        title: "No ligands selected",
        description: "Please select ligands to prepare.",
      });
      return;
    }

    try {
      const response = await processLigands.mutateAsync({
        ligand_ids: selectedLigands,
        filters,
        preparation_settings: preparationSettings
      });
      
      if (response && typeof response === 'object' && 'results' in response) {
        const typedResponse = response as { results: any[] };
        toast({
          title: "Preparation Started",
          description: `Processing ${typedResponse.results.length} ligands for docking.`,
        });
      }
    } catch (error) {
      console.error('Error preparing ligands:', error);
    }
  };

  // Delete ligand
  const handleDeleteLigand = async (ligandId: string) => {
    try {
      await deleteLigand.mutateAsync(ligandId);
      setSelectedLigands(prev => prev.filter(id => id !== ligandId));
    } catch (error) {
      console.error('Error deleting ligand:', error);
    }
  };

  // Toggle ligand selection
  const toggleLigandSelection = (ligandId: string) => {
    setSelectedLigands(prev => 
      prev.includes(ligandId) 
        ? prev.filter(id => id !== ligandId)
        : [...prev, ligandId]
    );
  };

  // Check if filters should be shown
  const shouldShowFilters = ligands.length > 0 && ligands.some(ligand => 
    ligand.molecular_weight || ligand.logp || ligand.hbd || ligand.hba || ligand.rotatable_bonds
  );

  return (
    <div className="space-y-6">
      {/* Upload Section */}
      <Card className="border-0 bg-white/60 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="flex items-center">
            <Upload className="h-5 w-5 mr-2 text-blue-600" />
            Ligand Input
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs value={selectedTab} onValueChange={setSelectedTab}>
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="file">Upload File</TabsTrigger>
              <TabsTrigger value="pubchem">PubChem</TabsTrigger>
              <TabsTrigger value="smiles">SMILES</TabsTrigger>
            </TabsList>

            <TabsContent value="file" className="space-y-4">
              <div>
                <Label htmlFor="file-upload">Upload Ligand File</Label>
                <Input
                  id="file-upload"
                  type="file"
                  accept=".sdf,.mol,.mol2,.smi,.smiles"
                  onChange={handleFileUpload}
                  className="mt-1"
                />
                <p className="text-sm text-gray-500 mt-1">
                  Supported formats: SDF, MOL, MOL2, SMI, SMILES
                </p>
              </div>
              <div>
                <Label htmlFor="file-name">Ligand Name</Label>
                <Input
                  id="file-name"
                  value={ligandName}
                  onChange={(e) => setLigandName(e.target.value)}
                  placeholder="Enter ligand name"
                  className="mt-1"
                />
              </div>
              {file?.name.endsWith('.smi') || file?.name.endsWith('.smiles') ? (
                <div>
                  <Label htmlFor="smiles-preview">SMILES String</Label>
                  <Input
                    id="smiles-preview"
                    value={smilesString}
                    onChange={(e) => setSmilesString(e.target.value)}
                    placeholder="SMILES will be loaded from file"
                    className="mt-1"
                  />
                </div>
              ) : null}
              <Button 
                onClick={handleCreateFromFile}
                disabled={!file || !ligandName || createLigand.isPending}
                className="w-full"
              >
                <Upload className="h-4 w-4 mr-2" />
                {createLigand.isPending ? 'Creating...' : 'Create Ligand'}
              </Button>
            </TabsContent>

            <TabsContent value="pubchem" className="space-y-4">
              <div>
                <Label htmlFor="pubchem-cid">PubChem CID</Label>
                <Input
                  id="pubchem-cid"
                  value={pubchemCid}
                  onChange={(e) => setPubchemCid(e.target.value)}
                  placeholder="Enter PubChem CID (e.g., 2244)"
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="pubchem-name">Ligand Name (Optional)</Label>
                <Input
                  id="pubchem-name"
                  value={ligandName}
                  onChange={(e) => setLigandName(e.target.value)}
                  placeholder="Custom name or leave empty for IUPAC name"
                  className="mt-1"
                />
              </div>
              <Button 
                onClick={handleFetchFromPubChem}
                disabled={!pubchemCid || fetchFromPubChem.isPending}
                className="w-full"
              >
                <Database className="h-4 w-4 mr-2" />
                {fetchFromPubChem.isPending ? 'Fetching...' : 'Fetch from PubChem'}
              </Button>
            </TabsContent>

            <TabsContent value="smiles" className="space-y-4">
              <div>
                <Label htmlFor="smiles-input">SMILES String</Label>
                <Input
                  id="smiles-input"
                  value={smilesString}
                  onChange={(e) => setSmilesString(e.target.value)}
                  placeholder="Enter SMILES string (e.g., CCO)"
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="smiles-name">Ligand Name</Label>
                <Input
                  id="smiles-name"
                  value={ligandName}
                  onChange={(e) => setLigandName(e.target.value)}
                  placeholder="Enter ligand name"
                  className="mt-1"
                />
              </div>
              <Button 
                onClick={handleCreateFromSmiles}
                disabled={!smilesString || !ligandName || createLigand.isPending}
                className="w-full"
              >
                <Beaker className="h-4 w-4 mr-2" />
                {createLigand.isPending ? 'Creating...' : 'Create from SMILES'}
              </Button>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Ligand List and Properties */}
      {ligands.length > 0 && (
        <Card className="border-0 bg-white/60 backdrop-blur-sm">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center">
                <Atom className="h-5 w-5 mr-2 text-purple-600" />
                Ligands ({ligands.length})
              </CardTitle>
              <div className="flex space-x-2">
                <Button
                  variant="outline"
                  onClick={handleCalculateProperties}
                  disabled={selectedLigands.length === 0 || calculateProperties.isPending}
                  size="sm"
                >
                  <Beaker className="h-4 w-4 mr-2" />
                  Calculate Properties
                </Button>
                {shouldShowFilters && (
                  <Button
                    variant="outline"
                    onClick={() => setShowFilters(!showFilters)}
                    size="sm"
                  >
                    <Filter className="h-4 w-4 mr-2" />
                    {showFilters ? 'Hide' : 'Show'} Filters
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {/* Molecular Filters */}
            {shouldShowFilters && showFilters && (
              <div className="mb-6 p-4 border border-gray-200 rounded-lg bg-gray-50">
                <h4 className="font-medium mb-4">Molecular Filters</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label>Molecular Weight Range</Label>
                    <div className="flex space-x-2 mt-1">
                      <Input
                        type="number"
                        placeholder="Min"
                        value={filters.mw_min}
                        onChange={(e) => setFilters(prev => ({ ...prev, mw_min: Number(e.target.value) }))}
                      />
                      <Input
                        type="number"
                        placeholder="Max"
                        value={filters.mw_max}
                        onChange={(e) => setFilters(prev => ({ ...prev, mw_max: Number(e.target.value) }))}
                      />
                    </div>
                  </div>
                  <div>
                    <Label>LogP Range</Label>
                    <div className="flex space-x-2 mt-1">
                      <Input
                        type="number"
                        step="0.1"
                        placeholder="Min"
                        value={filters.logp_min}
                        onChange={(e) => setFilters(prev => ({ ...prev, logp_min: Number(e.target.value) }))}
                      />
                      <Input
                        type="number"
                        step="0.1"
                        placeholder="Max"
                        value={filters.logp_max}
                        onChange={(e) => setFilters(prev => ({ ...prev, logp_max: Number(e.target.value) }))}
                      />
                    </div>
                  </div>
                  <div>
                    <Label>H-Bond Donors (Max)</Label>
                    <Input
                      type="number"
                      value={filters.hbd_max}
                      onChange={(e) => setFilters(prev => ({ ...prev, hbd_max: Number(e.target.value) }))}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>H-Bond Acceptors (Max)</Label>
                    <Input
                      type="number"
                      value={filters.hba_max}
                      onChange={(e) => setFilters(prev => ({ ...prev, hba_max: Number(e.target.value) }))}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Rotatable Bonds (Max)</Label>
                    <Input
                      type="number"
                      value={filters.rotatable_bonds_max}
                      onChange={(e) => setFilters(prev => ({ ...prev, rotatable_bonds_max: Number(e.target.value) }))}
                      className="mt-1"
                    />
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="lipinski"
                      checked={filters.lipinski_compliant}
                      onCheckedChange={(checked) => setFilters(prev => ({ ...prev, lipinski_compliant: !!checked }))}
                    />
                    <Label htmlFor="lipinski">Lipinski Rule of Five Compliant</Label>
                  </div>
                </div>
                <Button onClick={handleApplyFilters} className="mt-4">
                  <Filter className="h-4 w-4 mr-2" />
                  Apply Filters
                </Button>
              </div>
            )}

            {/* Ligand Table */}
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b">
                    <th className="text-left p-2">
                      <Checkbox
                        checked={selectedLigands.length === ligands.length}
                        onCheckedChange={(checked) => {
                          setSelectedLigands(checked ? ligands.map(l => l.id) : []);
                        }}
                      />
                    </th>
                    <th className="text-left p-2">Name</th>
                    <th className="text-left p-2">Source</th>
                    <th className="text-left p-2">MW</th>
                    <th className="text-left p-2">LogP</th>
                    <th className="text-left p-2">HBD</th>
                    <th className="text-left p-2">HBA</th>
                    <th className="text-left p-2">Status</th>
                    <th className="text-left p-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {ligands.map((ligand) => (
                    <tr key={ligand.id} className="border-b hover:bg-gray-50">
                      <td className="p-2">
                        <Checkbox
                          checked={selectedLigands.includes(ligand.id)}
                          onCheckedChange={() => toggleLigandSelection(ligand.id)}
                        />
                      </td>
                      <td className="p-2 font-medium">{ligand.name}</td>
                      <td className="p-2">
                        {ligand.pubchem_id ? (
                          <Badge variant="secondary">PubChem {ligand.pubchem_id}</Badge>
                        ) : ligand.structure_file_path ? (
                          <Badge variant="secondary">File</Badge>
                        ) : (
                          <Badge variant="secondary">SMILES</Badge>
                        )}
                      </td>
                      <td className="p-2">{ligand.molecular_weight ? `${ligand.molecular_weight.toFixed(1)}` : 'N/A'}</td>
                      <td className="p-2">{ligand.logp ? `${ligand.logp.toFixed(2)}` : 'N/A'}</td>
                      <td className="p-2">{ligand.hbd ?? 'N/A'}</td>
                      <td className="p-2">{ligand.hba ?? 'N/A'}</td>
                      <td className="p-2">
                        <Badge 
                          variant={
                            ligand.preparation_status === 'completed' ? 'default' : 
                            ligand.preparation_status === 'processing' ? 'secondary' :
                            ligand.preparation_status === 'failed' ? 'destructive' : 'outline'
                          }
                        >
                          {ligand.preparation_status === 'completed' && <CheckCircle className="h-3 w-3 mr-1" />}
                          {ligand.preparation_status === 'processing' && <Clock className="h-3 w-3 mr-1" />}
                          {ligand.preparation_status === 'failed' && <AlertCircle className="h-3 w-3 mr-1" />}
                          {ligand.preparation_status}
                        </Badge>
                      </td>
                      <td className="p-2">
                        <div className="flex space-x-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setSelectedLigandForView(ligand)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDeleteLigand(ligand.id)}
                            className="text-red-600 hover:text-red-800"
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
          </CardContent>
        </Card>
      )}

      {/* Preparation Settings and Process */}
      {selectedLigands.length > 0 && (
        <Card className="border-0 bg-white/60 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="flex items-center">
              <Play className="h-5 w-5 mr-2 text-green-600" />
              Ligand Preparation for Docking
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-4">
                <h4 className="font-medium">OpenBabel Settings</h4>
                <div className="space-y-3">
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="remove-water"
                      checked={preparationSettings.remove_water}
                      onCheckedChange={(checked) => 
                        setPreparationSettings(prev => ({ ...prev, remove_water: !!checked }))
                      }
                    />
                    <Label htmlFor="remove-water">Remove water molecules</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="add-hydrogens"
                      checked={preparationSettings.add_hydrogens}
                      onCheckedChange={(checked) => 
                        setPreparationSettings(prev => ({ ...prev, add_hydrogens: !!checked }))
                      }
                    />
                    <Label htmlFor="add-hydrogens">Add hydrogen atoms</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="assign-charges"
                      checked={preparationSettings.assign_charges}
                      onCheckedChange={(checked) => 
                        setPreparationSettings(prev => ({ ...prev, assign_charges: !!checked }))
                      }
                    />
                    <Label htmlFor="assign-charges">Assign partial charges</Label>
                  </div>
                  {preparationSettings.assign_charges && (
                    <div>
                      <Label htmlFor="ph-value">pH Value</Label>
                      <Input
                        id="ph-value"
                        type="number"
                        step="0.1"
                        value={preparationSettings.ph}
                        onChange={(e) => 
                          setPreparationSettings(prev => ({ ...prev, ph: Number(e.target.value) }))
                        }
                        className="mt-1"
                      />
                    </div>
                  )}
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="optimize-geometry"
                      checked={preparationSettings.optimize_geometry}
                      onCheckedChange={(checked) => 
                        setPreparationSettings(prev => ({ ...prev, optimize_geometry: !!checked }))
                      }
                    />
                    <Label htmlFor="optimize-geometry">Optimize 3D geometry</Label>
                  </div>
                </div>
              </div>
              <div className="space-y-4">
                <h4 className="font-medium">Output Settings</h4>
                <div>
                  <Label htmlFor="output-format">Output Format</Label>
                  <Select
                    value={preparationSettings.output_format}
                    onValueChange={(value) => 
                      setPreparationSettings(prev => ({ ...prev, output_format: value }))
                    }
                  >
                    <SelectTrigger className="mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PDBQT">PDBQT (AutoDock)</SelectItem>
                      <SelectItem value="SDF">SDF</SelectItem>
                      <SelectItem value="MOL2">MOL2</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="p-3 bg-blue-50 rounded-lg">
                  <h5 className="font-medium text-blue-900">Selected Ligands</h5>
                  <p className="text-sm text-blue-700">{selectedLigands.length} ligands ready for preparation</p>
                </div>
              </div>
            </div>
            
            <Separator />
            
            <Button 
              onClick={handlePrepareLigands}
              disabled={processLigands.isPending}
              className="w-full"
              size="lg"
            >
              <Play className="h-4 w-4 mr-2" />
              {processLigands.isPending ? 'Preparing Ligands...' : 'Prepare Ligands for Docking'}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* 3D Visualization Modal */}
      {selectedLigandForView && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-4xl w-full max-h-[80vh] overflow-auto">
            <div className="p-4 border-b flex items-center justify-between">
              <h3 className="text-lg font-semibold">3D Ligand Visualization - {selectedLigandForView.name}</h3>
              <Button variant="ghost" onClick={() => setSelectedLigandForView(null)}>
                ×
              </Button>
            </div>
            <div className="p-4">
              <LigandVisualization
                ligandId={selectedLigandForView.id}
                smilesString={selectedLigandForView.smiles_string}
                molecularFormula={selectedLigandForView.molecular_formula}
                structureFilePath={selectedLigandForView.structure_file_path}
              />
              <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                <div>
                  <span className="font-medium">Molecular Weight:</span>
                  <div>{selectedLigandForView.molecular_weight ? `${selectedLigandForView.molecular_weight.toFixed(1)} Da` : 'N/A'}</div>
                </div>
                <div>
                  <span className="font-medium">LogP:</span>
                  <div>{selectedLigandForView.logp ? selectedLigandForView.logp.toFixed(2) : 'N/A'}</div>
                </div>
                <div>
                  <span className="font-medium">H-Bond Donors:</span>
                  <div>{selectedLigandForView.hbd ?? 'N/A'}</div>
                </div>
                <div>
                  <span className="font-medium">H-Bond Acceptors:</span>
                  <div>{selectedLigandForView.hba ?? 'N/A'}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LigandWorkflow;
