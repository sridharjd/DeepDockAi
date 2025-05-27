import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Upload, Dna, Search, Download, Eye, Loader2 } from 'lucide-react';
import FileUploader from '@/components/FileUploader';
import ProteinTable from '@/components/ProteinTable';
import { useProteins, useCreateProtein } from '@/hooks/useProteins';
import { toast } from '@/components/ui/use-toast';


const ProteinModule = () => {
  const [pdbId, setPdbId] = useState('');
  const [fetching, setFetching] = useState(false);
  
  const { data: proteins, isLoading } = useProteins();
  const createProtein = useCreateProtein();

  const handleFetchFromPDB = async () => {
  if (!pdbId.trim()) return;

  setFetching(true);
  try {
    await createProtein.mutateAsync({
      name: `PDB Structure ${pdbId.toUpperCase()}`,
      pdb_id: pdbId.toUpperCase(),
      description: `Fetched from RCSB PDB: ${pdbId.toUpperCase()}`,
      preparation_status: 'pending',
      preparation_settings: {
        remove_water: true,
        add_hydrogens: true,
        assign_charges: true,
        output_format: 'pdbqt'
      },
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
      description: error.message || 'Failed to fetch protein from PDB',
      variant: 'destructive',
    });
  } finally {
    setFetching(false);
  }
};

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center">
                <Dna className="h-5 w-5 mr-2 text-teal-600" />
                Protein Structure Preparation
              </CardTitle>
              <CardDescription>
                Fetch and prepare protein structures from RCSB PDB for molecular docking
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="fetch" className="space-y-4">
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="fetch">Fetch Structure</TabsTrigger>
                  <TabsTrigger value="prepare">Preparation</TabsTrigger>
                  <TabsTrigger value="results">Results</TabsTrigger>
                </TabsList>

                <TabsContent value="fetch" className="space-y-4">
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="pdb-input">PDB ID</Label>
                        <Input 
                          id="pdb-input" 
                          placeholder="e.g., 1HSG (HIV-1 protease)"
                          value={pdbId}
                          onChange={(e) => setPdbId(e.target.value)}
                          className="bg-white/80"
                        />
                      </div>
                      <div className="flex items-end">
                        <Button 
                          className="w-full bg-teal-600 hover:bg-teal-700"
                          onClick={handleFetchFromPDB}
                          disabled={fetching || !pdbId.trim()}
                        >
                          {fetching ? (
                            <>
                              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                              Fetching...
                            </>
                          ) : (
                            <>
                              <Search className="h-4 w-4 mr-2" />
                              Fetch from PDB
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                    
                    <div className="text-center my-4">
                      <span className="text-slate-400 text-sm">OR</span>
                    </div>
                    
                    <FileUploader 
                      acceptedTypes=".xlsx,.csv"
                      title="Upload PDB IDs"
                      description="Upload a file containing multiple PDB IDs for batch processing"
                    />
                  </div>
                </TabsContent>

                <TabsContent value="prepare" className="space-y-4">
                  {proteins && proteins.length > 0 ? (
                    <div className="space-y-4">
                      <div className="text-sm text-gray-600 mb-4">
                        Select proteins to prepare for docking. Preparation includes removing water molecules, adding hydrogens, and assigning partial charges.
                      </div>
                      <div className="space-y-2">
                        {proteins.slice(0, 3).map((protein) => (
                          <div key={protein.id} className="flex items-center justify-between p-3 border rounded-lg">
                            <div>
                              <span className="font-medium">{protein.name}</span>
                              {protein.pdb_id && (
                                <Badge variant="outline" className="ml-2">{protein.pdb_id}</Badge>
                              )}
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
                    </div>
                  ) : (
                    <div className="text-center py-8">
                      <Dna className="h-16 w-16 text-teal-300 mx-auto mb-4" />
                      <h3 className="text-lg font-semibold text-slate-700 mb-2">Structure Preparation</h3>
                      <p className="text-slate-500 mb-4">Fetch a protein structure to begin preparation</p>
                      <Button variant="outline" disabled>
                        Start Preparation
                      </Button>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="results" className="space-y-4">
                  {isLoading ? (
                    <div className="text-center py-8">
                      <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4" />
                      <p>Loading proteins...</p>
                    </div>
                  ) : (
                    <ProteinTable />
                  )}
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="text-lg">Preparation Settings</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Water Removal</Label>
                <div className="flex items-center space-x-2">
                  <input type="checkbox" id="remove-water" className="rounded" defaultChecked />
                  <label htmlFor="remove-water" className="text-sm">Remove water molecules</label>
                </div>
              </div>
              
              <div className="space-y-2">
                <Label>Hydrogen Addition</Label>
                <div className="flex items-center space-x-2">
                  <input type="checkbox" id="add-hydrogens" className="rounded" defaultChecked />
                  <label htmlFor="add-hydrogens" className="text-sm">Add hydrogens</label>
                </div>
              </div>
              
              <div className="space-y-2">
                <Label>Charge Assignment</Label>
                <div className="flex items-center space-x-2">
                  <input type="checkbox" id="assign-charges" className="rounded" defaultChecked />
                  <label htmlFor="assign-charges" className="text-sm">Assign partial charges</label>
                </div>
              </div>
              
              <div className="space-y-2">
                <Label>Output Format</Label>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="secondary" className="cursor-pointer hover:bg-teal-100">
                    PDBQT
                  </Badge>
                  <Badge variant="outline" className="cursor-pointer hover:bg-teal-50">
                    PDB
                  </Badge>
                  <Badge variant="outline" className="cursor-pointer hover:bg-teal-50">
                    MOL2
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="text-lg">Binding Site Detection</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Detection Method</Label>
                <div className="space-y-2">
                  <div className="flex items-center space-x-2">
                    <input type="radio" id="auto-detect" name="binding-site" className="rounded" defaultChecked />
                    <label htmlFor="auto-detect" className="text-sm">Auto-detect cavities</label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <input type="radio" id="manual-select" name="binding-site" className="rounded" />
                    <label htmlFor="manual-select" className="text-sm">Manual selection</label>
                  </div>
                </div>
              </div>
              
              <Button variant="outline" className="w-full" disabled>
                <Eye className="h-4 w-4 mr-2" />
                Visualize Structure
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default ProteinModule;
