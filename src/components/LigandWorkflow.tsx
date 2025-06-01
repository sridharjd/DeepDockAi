
import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { useLigands } from '@/hooks/useLigands';
import { apiClient } from '@/lib/api';
import { Loader2, Plus, Search, Eye, Download, ArrowRight } from 'lucide-react';

const LigandWorkflow = () => {
  const { toast } = useToast();
  const { data: ligands = [], isLoading, refetch } = useLigands();
  const [activeTab, setActiveTab] = useState('input');
  
  // Input state
  const [inputType, setInputType] = useState<'pubchem' | 'smiles'>('pubchem');
  const [pubchemId, setPubchemId] = useState('');
  const [ligandName, setLigandName] = useState('');
  const [smilesString, setSmilesString] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // Filter state
  const [selectedForProcessing, setSelectedForProcessing] = useState<string[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  // Ready for docking state
  const [selectedForDocking, setSelectedForDocking] = useState<string[]>([]);

  const handleCreateLigand = async () => {
    try {
      setIsCreating(true);
      
      if (inputType === 'pubchem') {
        if (!pubchemId.trim()) {
          toast({
            variant: "destructive",
            title: "Error",
            description: "Please enter a PubChem CID",
          });
          return;
        }

        await apiClient.fetchLigandFromPubChemPost({
          cid: pubchemId.trim(),
          name: ligandName.trim() || undefined
        });

        toast({
          title: "Success",
          description: "Ligand fetched from PubChem successfully",
        });
      } else {
        if (!smilesString.trim() || !ligandName.trim()) {
          toast({
            variant: "destructive",
            title: "Error",
            description: "Please enter both SMILES string and ligand name",
          });
          return;
        }

        await apiClient.createLigand({
          name: ligandName.trim(),
          smiles: smilesString.trim()
        });

        toast({
          title: "Success",
          description: "Ligand created successfully",
        });
      }

      // Reset form
      setPubchemId('');
      setLigandName('');
      setSmilesString('');
      refetch();
      
    } catch (error) {
      console.error('Error creating ligand:', error);
      toast({
        variant: "destructive",
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to create ligand",
      });
    } finally {
      setIsCreating(false);
    }
  };

  const handleProcessLigands = async () => {
    if (selectedForProcessing.length === 0) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please select ligands to process",
      });
      return;
    }

    try {
      setIsProcessing(true);
      
      await apiClient.processLigands({
        ligand_ids: selectedForProcessing,
        preparation_settings: {
          // Add any preparation settings here
        }
      });

      toast({
        title: "Success",
        description: `${selectedForProcessing.length} ligands processed successfully`,
      });

      setSelectedForProcessing([]);
      refetch();
      
    } catch (error) {
      console.error('Error processing ligands:', error);
      toast({
        variant: "destructive",
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to process ligands",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleMoveToDockin = () => {
    if (selectedForDocking.length === 0) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please select ligands to move to docking",
      });
      return;
    }

    // Store selected ligand IDs in localStorage
    localStorage.setItem('selectedLigandsForDocking', JSON.stringify(selectedForDocking));
    
    toast({
      title: "Success",
      description: `${selectedForDocking.length} ligands moved to docking`,
    });

    // Navigate to docking page
    window.location.href = '/services/docking';
  };

  const inputLigands = ligands.filter(ligand => !ligand.preparation_status || ligand.preparation_status === 'pending');
  const prepareLigands = ligands.filter(ligand => ligand.preparation_status === 'pending');
  const readyLigands = ligands.filter(ligand => ligand.preparation_status === 'completed');

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="input">
            Input ({inputLigands.length})
          </TabsTrigger>
          <TabsTrigger value="prepare">
            Prepare ({prepareLigands.length})
          </TabsTrigger>
          <TabsTrigger value="ready">
            Ready for Docking ({readyLigands.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="input">
          <Card>
            <CardHeader>
              <CardTitle>Add New Ligand</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex space-x-4">
                <Button
                  variant={inputType === 'pubchem' ? 'default' : 'outline'}
                  onClick={() => setInputType('pubchem')}
                >
                  PubChem CID
                </Button>
                <Button
                  variant={inputType === 'smiles' ? 'default' : 'outline'}
                  onClick={() => setInputType('smiles')}
                >
                  SMILES String
                </Button>
              </div>

              {inputType === 'pubchem' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                    <Label htmlFor="ligand-name">Custom Name (Optional)</Label>
                    <Input
                      id="ligand-name"
                      value={ligandName}
                      onChange={(e) => setLigandName(e.target.value)}
                      placeholder="Enter custom name"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="ligand-name-smiles">Ligand Name</Label>
                    <Input
                      id="ligand-name-smiles"
                      value={ligandName}
                      onChange={(e) => setLigandName(e.target.value)}
                      placeholder="Enter ligand name"
                    />
                  </div>
                  <div>
                    <Label htmlFor="smiles">SMILES String</Label>
                    <Textarea
                      id="smiles"
                      value={smilesString}
                      onChange={(e) => setSmilesString(e.target.value)}
                      placeholder="Enter SMILES string"
                    />
                  </div>
                </div>
              )}

              <Button onClick={handleCreateLigand} disabled={isCreating}>
                {isCreating ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Creating...
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4 mr-2" />
                    Add Ligand
                  </>
                )}
              </Button>
            </CardContent>
          </Card>

          {inputLigands.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Available Ligands</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr>
                        <th className="text-left">Name</th>
                        <th className="text-left">PubChem ID</th>
                        <th className="text-left">Status</th>
                        <th className="text-left">SMILES</th>
                        <th className="text-left">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inputLigands.map((ligand) => (
                        <tr key={ligand.id}>
                          <td>{ligand.name}</td>
                          <td>{ligand.pubchem_id || 'N/A'}</td>
                          <td>
                            <Badge variant="secondary">
                              {ligand.preparation_status || 'pending'}
                            </Badge>
                          </td>
                          <td className="font-mono text-sm">{ligand.smiles?.substring(0, 50)}...</td>
                          <td>
                            <div className="flex space-x-2">
                              <Button variant="outline" size="sm">
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button variant="outline" size="sm">
                                <Download className="h-4 w-4" />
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
        </TabsContent>

        <TabsContent value="prepare">
          <Card>
            <CardHeader>
              <CardTitle>Ligand Preparation</CardTitle>
            </CardHeader>
            <CardContent>
              {prepareLigands.length === 0 ? (
                <p className="text-muted-foreground">No ligands available for preparation</p>
              ) : (
                <div className="space-y-4">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr>
                          <th className="text-left">
                            <Checkbox
                              checked={selectedForProcessing.length === prepareLigands.length}
                              onCheckedChange={(checked) => {
                                if (checked) {
                                  setSelectedForProcessing(prepareLigands.map(l => l.id));
                                } else {
                                  setSelectedForProcessing([]);
                                }
                              }}
                            />
                          </th>
                          <th className="text-left">Name</th>
                          <th className="text-left">PubChem ID</th>
                          <th className="text-left">Status</th>
                          <th className="text-left">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {prepareLigands.map((ligand) => (
                          <tr key={ligand.id}>
                            <td>
                              <Checkbox
                                checked={selectedForProcessing.includes(ligand.id)}
                                onCheckedChange={(checked) => {
                                  if (checked) {
                                    setSelectedForProcessing([...selectedForProcessing, ligand.id]);
                                  } else {
                                    setSelectedForProcessing(selectedForProcessing.filter(id => id !== ligand.id));
                                  }
                                }}
                              />
                            </td>
                            <td>{ligand.name}</td>
                            <td>{ligand.pubchem_id || 'N/A'}</td>
                            <td>
                              <Badge variant="secondary">
                                {ligand.preparation_status || 'pending'}
                              </Badge>
                            </td>
                            <td>
                              <div className="flex space-x-2">
                                <Button variant="outline" size="sm">
                                  <Eye className="h-4 w-4" />
                                </Button>
                                <Button variant="outline" size="sm">
                                  <Download className="h-4 w-4" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex justify-end">
                    <Button onClick={handleProcessLigands} disabled={isProcessing || selectedForProcessing.length === 0}>
                      {isProcessing ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          Processing...
                        </>
                      ) : (
                        `Process Selected (${selectedForProcessing.length})`
                      )}
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ready">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Ready for Docking</CardTitle>
                <Button 
                  onClick={handleMoveToDockin}
                  disabled={selectedForDocking.length === 0}
                  className="ml-auto"
                >
                  <ArrowRight className="h-4 w-4 mr-2" />
                  Move to Docking ({selectedForDocking.length})
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {readyLigands.length === 0 ? (
                <p className="text-muted-foreground">No ligands ready for docking</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr>
                        <th className="text-left">
                          <Checkbox
                            checked={selectedForDocking.length === readyLigands.length}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedForDocking(readyLigands.map(l => l.id));
                              } else {
                                setSelectedForDocking([]);
                              }
                            }}
                          />
                        </th>
                        <th className="text-left">Name</th>
                        <th className="text-left">PubChem ID</th>
                        <th className="text-left">Status</th>
                        <th className="text-left">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {readyLigands.map((ligand) => (
                        <tr key={ligand.id}>
                          <td>
                            <Checkbox
                              checked={selectedForDocking.includes(ligand.id)}
                              onCheckedChange={(checked) => {
                                if (checked) {
                                  setSelectedForDocking([...selectedForDocking, ligand.id]);
                                } else {
                                  setSelectedForDocking(selectedForDocking.filter(id => id !== ligand.id));
                                }
                              }}
                            />
                          </td>
                          <td>{ligand.name}</td>
                          <td>{ligand.pubchem_id || 'N/A'}</td>
                          <td>
                            <Badge variant="default">
                              {ligand.preparation_status}
                            </Badge>
                          </td>
                          <td>
                            <div className="flex space-x-2">
                              <Button variant="outline" size="sm">
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button variant="outline" size="sm">
                                <Download className="h-4 w-4" />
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
    </div>
  );
};

export default LigandWorkflow;
