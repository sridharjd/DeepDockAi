
import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Upload, Search, Filter, Eye, Download, Loader2, Dna, Atom } from 'lucide-react';
import { useProteins, useCreateProtein } from '@/hooks/useProteins';
import { useToast } from '@/hooks/use-toast';
import ProteinVisualization from './ProteinVisualization';
import ProteinFilters from './ProteinFilters';

const ProteinPreparationWorkflow = () => {
  const [pdbId, setPdbId] = useState('');
  const [fetching, setFetching] = useState(false);
  const [selectedProtein, setSelectedProtein] = useState<string | null>(null);
  const [preparationSettings, setPreparationSettings] = useState({
    remove_water: true,
    add_hydrogens: true,
    assign_charges: true,
    remove_heteroatoms: false,
    optimize_side_chains: true,
    ph: 7.4,
    output_format: 'pdbqt'
  });

  const { data: proteins, isLoading } = useProteins();
  const createProtein = useCreateProtein();
  const { toast } = useToast();

  const handleFetchFromPDB = async () => {
    if (!pdbId.trim()) return;

    setFetching(true);
    try {
      await createProtein.mutateAsync({
        name: `PDB Structure ${pdbId.toUpperCase()}`,
        pdb_id: pdbId.toUpperCase(),
        description: `Fetched from RCSB PDB: ${pdbId.toUpperCase()}`,
        preparation_status: 'pending',
        preparation_settings: preparationSettings,
      });

      setPdbId('');
      toast({
        title: 'Success',
        description: `Protein ${pdbId.toUpperCase()} fetched successfully`,
      });
    } catch (error) {
      console.error('Error fetching from PDB:', error);
      toast({
        title: 'Error',
        description: 'Failed to fetch protein from PDB',
        variant: 'destructive',
      });
    } finally {
      setFetching(false);
    }
  };

  const handlePrepareProtein = async (proteinId: string) => {
    try {
      // Simulate preparation process
      toast({
        title: 'Preparation Started',
        description: 'Protein preparation has been initiated',
      });
      
      // In a real implementation, this would trigger the actual preparation
      setTimeout(() => {
        toast({
          title: 'Preparation Complete',
          description: 'Protein is now ready for docking',
        });
      }, 3000);
    } catch (error) {
      console.error('Error preparing protein:', error);
      toast({
        title: 'Error',
        description: 'Failed to prepare protein',
        variant: 'destructive',
      });
    }
  };

  const readyForDockingProteins = proteins?.filter(p => p.preparation_status === 'completed') || [];

  return (
    <div className="space-y-6">
      <Tabs defaultValue="fetch" className="space-y-6">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="fetch">Fetch/Upload</TabsTrigger>
          <TabsTrigger value="filter">Filter & Select</TabsTrigger>
          <TabsTrigger value="prepare">Prepare</TabsTrigger>
          <TabsTrigger value="visualize">Visualize</TabsTrigger>
        </TabsList>

        <TabsContent value="fetch" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Search className="h-5 w-5 mr-2 text-blue-600" />
                  Fetch from PDB
                </CardTitle>
                <CardDescription>
                  Download protein structures from RCSB Protein Data Bank
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="pdb-input">PDB ID</Label>
                  <div className="flex space-x-2">
                    <Input 
                      id="pdb-input" 
                      placeholder="e.g., 1HSG, 3CL0, 6LU7"
                      value={pdbId}
                      onChange={(e) => setPdbId(e.target.value.toUpperCase())}
                      className="flex-1"
                    />
                    <Button 
                      onClick={handleFetchFromPDB}
                      disabled={fetching || !pdbId.trim()}
                    >
                      {fetching ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Search className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>
                <div className="text-sm text-gray-600">
                  Popular targets: 1HSG (HIV protease), 3CL0 (SARS-CoV), 6LU7 (COVID-19)
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Upload className="h-5 w-5 mr-2 text-green-600" />
                  Upload Structure
                </CardTitle>
                <CardDescription>
                  Upload your own protein structure files
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center">
                  <Upload className="h-8 w-8 mx-auto mb-2 text-gray-400" />
                  <p className="text-sm text-gray-600 mb-2">
                    Drop files here or click to browse
                  </p>
                  <p className="text-xs text-gray-500">
                    Supports: PDB, PDBQT, MOL2, CIF
                  </p>
                  <input 
                    type="file" 
                    accept=".pdb,.pdbqt,.mol2,.cif"
                    className="hidden"
                    multiple
                  />
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="filter" className="space-y-6">
          <ProteinFilters />
          
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <Filter className="h-5 w-5 mr-2 text-purple-600" />
                Available Proteins
              </CardTitle>
              <CardDescription>
                Select proteins for preparation and docking
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="text-center py-8">
                  <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4" />
                  <p>Loading proteins...</p>
                </div>
              ) : proteins && proteins.length > 0 ? (
                <div className="space-y-2">
                  {proteins.map((protein) => (
                    <div key={protein.id} className="flex items-center justify-between p-3 border rounded-lg hover:bg-gray-50">
                      <div className="flex items-center space-x-3">
                        <Checkbox 
                          checked={selectedProtein === protein.id}
                          onCheckedChange={(checked) => setSelectedProtein(checked ? protein.id : null)}
                        />
                        <div>
                          <span className="font-medium">{protein.name}</span>
                          {protein.pdb_id && (
                            <Badge variant="outline" className="ml-2">{protein.pdb_id}</Badge>
                          )}
                        </div>
                      </div>
                      <Badge className={
                        protein.preparation_status === 'completed' ? 'bg-green-100 text-green-800' :
                        protein.preparation_status === 'processing' ? 'bg-blue-100 text-blue-800' :
                        protein.preparation_status === 'failed' ? 'bg-red-100 text-red-800' :
                        'bg-yellow-100 text-yellow-800'
                      }>
                        {protein.preparation_status}
                      </Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <Dna className="h-16 w-16 text-gray-300 mx-auto mb-4" />
                  <p className="text-gray-500 mb-4">No proteins available</p>
                  <p className="text-sm text-gray-400">Fetch or upload proteins to get started</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="prepare" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Atom className="h-5 w-5 mr-2 text-orange-600" />
                  Preparation Settings
                </CardTitle>
                <CardDescription>
                  Configure protein preparation parameters
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-4">
                  <div className="flex items-center space-x-2">
                    <Checkbox 
                      id="remove-water"
                      checked={preparationSettings.remove_water}
                      onCheckedChange={(checked) => 
                        setPreparationSettings(prev => ({ ...prev, remove_water: checked as boolean }))
                      }
                    />
                    <Label htmlFor="remove-water">Remove water molecules</Label>
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    <Checkbox 
                      id="add-hydrogens"
                      checked={preparationSettings.add_hydrogens}
                      onCheckedChange={(checked) => 
                        setPreparationSettings(prev => ({ ...prev, add_hydrogens: checked as boolean }))
                      }
                    />
                    <Label htmlFor="add-hydrogens">Add hydrogen atoms</Label>
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    <Checkbox 
                      id="assign-charges"
                      checked={preparationSettings.assign_charges}
                      onCheckedChange={(checked) => 
                        setPreparationSettings(prev => ({ ...prev, assign_charges: checked as boolean }))
                      }
                    />
                    <Label htmlFor="assign-charges">Assign partial charges</Label>
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    <Checkbox 
                      id="remove-heteroatoms"
                      checked={preparationSettings.remove_heteroatoms}
                      onCheckedChange={(checked) => 
                        setPreparationSettings(prev => ({ ...prev, remove_heteroatoms: checked as boolean }))
                      }
                    />
                    <Label htmlFor="remove-heteroatoms">Remove heteroatoms</Label>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="ph">pH Value</Label>
                    <Input 
                      id="ph"
                      type="number"
                      step="0.1"
                      min="1"
                      max="14"
                      value={preparationSettings.ph}
                      onChange={(e) => 
                        setPreparationSettings(prev => ({ ...prev, ph: parseFloat(e.target.value) }))
                      }
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="output-format">Output Format</Label>
                    <Select 
                      value={preparationSettings.output_format}
                      onValueChange={(value) => 
                        setPreparationSettings(prev => ({ ...prev, output_format: value }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pdbqt">PDBQT (AutoDock)</SelectItem>
                        <SelectItem value="pdb">PDB</SelectItem>
                        <SelectItem value="mol2">MOL2</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <Button 
                  className="w-full"
                  onClick={() => selectedProtein && handlePrepareProtein(selectedProtein)}
                  disabled={!selectedProtein}
                >
                  Prepare Selected Protein
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Ready for Docking</CardTitle>
                <CardDescription>
                  Proteins prepared and ready for molecular docking
                </CardDescription>
              </CardHeader>
              <CardContent>
                {readyForDockingProteins.length > 0 ? (
                  <div className="space-y-2">
                    {readyForDockingProteins.map((protein) => (
                      <div key={protein.id} className="flex items-center justify-between p-3 border rounded-lg bg-green-50">
                        <div>
                          <span className="font-medium">{protein.name}</span>
                          {protein.pdb_id && (
                            <Badge variant="outline" className="ml-2">{protein.pdb_id}</Badge>
                          )}
                        </div>
                        <div className="flex space-x-2">
                          <Button size="sm" variant="outline">
                            <Eye className="h-4 w-4 mr-1" />
                            View
                          </Button>
                          <Button size="sm" variant="outline">
                            <Download className="h-4 w-4 mr-1" />
                            Download
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <Atom className="h-16 w-16 text-gray-300 mx-auto mb-4" />
                    <p className="text-gray-500 mb-2">No proteins ready yet</p>
                    <p className="text-sm text-gray-400">Prepare proteins to make them ready for docking</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="visualize" className="space-y-6">
          <ProteinVisualization selectedProtein={selectedProtein} />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ProteinPreparationWorkflow;
