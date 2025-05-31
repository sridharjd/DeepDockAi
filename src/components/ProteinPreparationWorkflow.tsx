
import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Eye, Download, Trash2, Database, Settings, Grid3X3 } from 'lucide-react';
import { useProteins, useCreateProtein } from '@/hooks/useProteins';
import { useToast } from '@/hooks/use-toast';
import Viewer3DModal from '@/components/Viewer3DModal';

interface ProteinPreparationWorkflowProps {
  organizationId?: string;
}

const ProteinPreparationWorkflow: React.FC<ProteinPreparationWorkflowProps> = ({ organizationId }) => {
  const [activeTab, setActiveTab] = useState('get');
  const [pdbId, setPdbId] = useState('');
  const [proteinName, setProteinName] = useState('');
  const [selectedProteinIds, setSelectedProteinIds] = useState<string[]>([]);
  const [preparationSettings, setPreparationSettings] = useState({
    remove_water: true,
    add_hydrogens: true,
    assign_charges: true,
    remove_heteroatoms: false,
    optimize_side_chains: true,
    ph: 7.4,
    output_format: 'pdbqt'
  });
  const [gridSettings, setGridSettings] = useState({
    grid_type: 'auto', // auto or manual
    center_x: 0,
    center_y: 0,
    center_z: 0,
    size_x: 20,
    size_y: 20,
    size_z: 20,
    spacing: 0.375
  });
  const [viewer3DOpen, setViewer3DOpen] = useState(false);
  const [selectedProteinForView, setSelectedProteinForView] = useState<any>(null);
  
  const { toast } = useToast();
  
  const { data: proteins = [], isLoading: proteinsLoading, refetch: refetchProteins } = useProteins();
  const createProteinMutation = useCreateProtein();

  const handlePdbFetch = async () => {
    if (!pdbId.trim()) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please enter a PDB ID",
      });
      return;
    }

    try {
      // Fetch FASTA sequence from RCSB PDB
      const response = await fetch(`https://data.rcsb.org/rest/v1/core/entry/${pdbId.toLowerCase()}`);
      if (!response.ok) {
        throw new Error('PDB ID not found');
      }
      
      const pdbData = await response.json();
      
      // Fetch FASTA sequence
      const fastaResponse = await fetch(`https://www.rcsb.org/fasta/entry/${pdbId.toLowerCase()}`);
      const fastaSequence = await fastaResponse.text();

      await createProteinMutation.mutateAsync({
        name: proteinName || `${pdbId.toUpperCase()}_${pdbData.struct?.title || 'Unknown'}`,
        pdb_id: pdbId.toUpperCase(),
        description: pdbData.struct?.title || '',
        fasta_sequence: fastaSequence,
        resolution: pdbData.refine?.[0]?.ls_d_res_high || null,
        method: pdbData.exptl?.[0]?.method || '',
        preparation_status: 'pending',
        preparationSettings: preparationSettings,
        organization_id: organizationId
      });
      
      setPdbId('');
      setProteinName('');
      
      toast({
        title: "Success",
        description: "Protein fetched successfully from RCSB PDB",
      });
    } catch (error) {
      console.error('PDB fetch error:', error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to fetch protein from RCSB PDB",
      });
    }
  };

  const handlePrepareProteins = async () => {
    if (selectedProteinIds.length === 0) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please select proteins to prepare",
      });
      return;
    }

    // TODO: Implement protein preparation
    toast({
      title: "Info",
      description: "Protein preparation will be implemented",
    });
  };

  const handleSetupGrid = (proteinId: string) => {
    // TODO: Implement grid setup
    toast({
      title: "Info",
      description: "Grid setup will be implemented",
    });
  };

  const handleViewProtein = (protein: any) => {
    setSelectedProteinForView(protein);
    setViewer3DOpen(true);
  };

  const handleDeleteProtein = async (id: string) => {
    // TODO: Implement protein deletion
    toast({
      title: "Info",
      description: "Protein deletion will be implemented",
    });
  };

  const libraryProteins = proteins.filter(p => p.preparation_status === 'pending');
  const readyProteins = proteins.filter(p => p.preparation_status === 'completed');

  return (
    <div className="space-y-6">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="get">Get Proteins</TabsTrigger>
          <TabsTrigger value="library">Library ({libraryProteins.length})</TabsTrigger>
          <TabsTrigger value="prepare">Prepare</TabsTrigger>
          <TabsTrigger value="ready">Ready for Docking ({readyProteins.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="get" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <Database className="h-5 w-5 mr-2 text-blue-600" />
                RCSB PDB Database
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="pdb-id">PDB ID</Label>
                <Input
                  id="pdb-id"
                  value={pdbId}
                  onChange={(e) => setPdbId(e.target.value)}
                  placeholder="Enter PDB ID (e.g., 1HTM)"
                />
              </div>
              <div>
                <Label htmlFor="protein-name">Protein Name (Optional)</Label>
                <Input
                  id="protein-name"
                  value={proteinName}
                  onChange={(e) => setProteinName(e.target.value)}
                  placeholder="Enter custom name"
                />
              </div>
              <Button 
                onClick={handlePdbFetch}
                disabled={createProteinMutation.isPending}
                className="w-full"
              >
                {createProteinMutation.isPending ? 'Fetching...' : 'Fetch from RCSB PDB'}
              </Button>
              <p className="text-sm text-gray-500">
                This will fetch the FASTA sequence and protein details from RCSB PDB database.
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="library" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Protein Library</CardTitle>
            </CardHeader>
            <CardContent>
              {libraryProteins.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  No proteins in library. Add proteins from the "Get Proteins" tab.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">
                        <Checkbox
                          checked={selectedProteinIds.length === libraryProteins.length}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setSelectedProteinIds(libraryProteins.map(p => p.id));
                            } else {
                              setSelectedProteinIds([]);
                            }
                          }}
                        />
                      </TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>PDB ID</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Resolution</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {libraryProteins.map((protein) => (
                      <TableRow key={protein.id}>
                        <TableCell>
                          <Checkbox
                            checked={selectedProteinIds.includes(protein.id)}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedProteinIds([...selectedProteinIds, protein.id]);
                              } else {
                                setSelectedProteinIds(selectedProteinIds.filter(id => id !== protein.id));
                              }
                            }}
                          />
                        </TableCell>
                        <TableCell className="font-medium">{protein.name}</TableCell>
                        <TableCell className="font-mono">{protein.pdb_id}</TableCell>
                        <TableCell>{protein.method}</TableCell>
                        <TableCell>{protein.resolution ? `${protein.resolution} Å` : 'N/A'}</TableCell>
                        <TableCell>
                          <div className="flex space-x-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleDeleteProtein(protein.id)}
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
              <CardTitle className="flex items-center">
                <Settings className="h-5 w-5 mr-2" />
                Preparation Settings
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="remove-water"
                    checked={preparationSettings.remove_water}
                    onCheckedChange={(checked) => 
                      setPreparationSettings(prev => ({ 
                        ...prev, 
                        remove_water: checked === true 
                      }))
                    }
                  />
                  <Label htmlFor="remove-water">Remove Water</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="add-hydrogens"
                    checked={preparationSettings.add_hydrogens}
                    onCheckedChange={(checked) => 
                      setPreparationSettings(prev => ({ 
                        ...prev, 
                        add_hydrogens: checked === true 
                      }))
                    }
                  />
                  <Label htmlFor="add-hydrogens">Add Hydrogens</Label>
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
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="remove-heteroatoms"
                    checked={preparationSettings.remove_heteroatoms}
                    onCheckedChange={(checked) => 
                      setPreparationSettings(prev => ({ 
                        ...prev, 
                        remove_heteroatoms: checked === true 
                      }))
                    }
                  />
                  <Label htmlFor="remove-heteroatoms">Remove Heteroatoms</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="optimize-side-chains"
                    checked={preparationSettings.optimize_side_chains}
                    onCheckedChange={(checked) => 
                      setPreparationSettings(prev => ({ 
                        ...prev, 
                        optimize_side_chains: checked === true 
                      }))
                    }
                  />
                  <Label htmlFor="optimize-side-chains">Optimize Side Chains</Label>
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
                  <Label htmlFor="output-format">Output Format</Label>
                  <Select 
                    value={preparationSettings.output_format} 
                    onValueChange={(value) => setPreparationSettings(prev => ({ 
                      ...prev, 
                      output_format: value 
                    }))}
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

              <Button 
                onClick={handlePrepareProteins}
                disabled={selectedProteinIds.length === 0}
                className="w-full"
              >
                Prepare {selectedProteinIds.length} Proteins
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
              {readyProteins.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  No proteins ready for docking. Prepare proteins from the "Prepare" tab.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>PDB ID</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Resolution</TableHead>
                      <TableHead>Grid Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {readyProteins.map((protein) => (
                      <TableRow key={protein.id}>
                        <TableCell className="font-medium">{protein.name}</TableCell>
                        <TableCell className="font-mono">{protein.pdb_id}</TableCell>
                        <TableCell>{protein.method}</TableCell>
                        <TableCell>{protein.resolution ? `${protein.resolution} Å` : 'N/A'}</TableCell>
                        <TableCell>
                          <Badge variant="outline">Not Set</Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex space-x-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleViewProtein(protein)}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleSetupGrid(protein.id)}
                            >
                              <Grid3X3 className="h-4 w-4" />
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
        structureType="protein"
        itemId={selectedProteinForView?.id || ''}
        itemName={selectedProteinForView?.name || ''}
        structureData={selectedProteinForView?.fasta_sequence}
      />
    </div>
  );
};

export default ProteinPreparationWorkflow;
