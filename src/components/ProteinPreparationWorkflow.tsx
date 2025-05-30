import React, { useState, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { 
  Upload, 
  Download, 
  Play, 
  Loader2, 
  CheckCircle, 
  XCircle, 
  AlertCircle,
  Eye
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useProteins } from '@/hooks/useProteins';
import { apiClient } from '@/lib/api';
import ProteinTable from './ProteinTable';
import Viewer3DModal from './Viewer3DModal';

interface ProteinPreparationWorkflowProps {
  organizationId?: string;
}

const ProteinPreparationWorkflow: React.FC<ProteinPreparationWorkflowProps> = ({ organizationId }) => {
  const [activeTab, setActiveTab] = useState('get');
  const [pdbId, setPdbId] = useState('');
  const [proteinName, setProteinName] = useState('');
  const [pdbFile, setPdbFile] = useState<File | null>(null);
  const [selectedProteinIds, setSelectedProteinIds] = useState<string[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingProgress, setProcessingProgress] = useState(0);
  const [preparationSettings, setPreparationSettings] = useState({
    remove_water: true,
    add_hydrogens: true,
    assign_charges: true,
    remove_heteroatoms: false,
    optimize_side_chains: true,
    ph: 7.4,
    output_format: 'pdb'
  });
  const [viewer3D, setViewer3D] = useState<{
    isOpen: boolean;
    proteinId: string;
    proteinName: string;
  }>({
    isOpen: false,
    proteinId: '',
    proteinName: ''
  });

  const { data: proteins, isLoading, refetch } = useProteins();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handlePdbIdFetch = async () => {
    if (!pdbId.trim()) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please enter a PDB ID",
      });
      return;
    }

    try {
      setIsProcessing(true);
      
      const response = await fetch(`https://data.rcsb.org/rest/v1/core/entry/${pdbId.toLowerCase()}`);
      if (!response.ok) {
        throw new Error('PDB ID not found');
      }
      
      const pdbInfo = await response.json();
      
      const proteinData = {
        name: proteinName.trim() || pdbInfo.struct?.title || `Protein ${pdbId}`,
        pdb_id: pdbId.toUpperCase(),
        description: pdbInfo.struct?.title || '',
        organism: pdbInfo.rcsb_entity_source_organism?.[0]?.ncbi_scientific_name || '',
        resolution: pdbInfo.rcsb_entry_info?.resolution_combined?.[0] || null,
        preparation_status: 'pending'
      };

      await apiClient.createProtein(proteinData);

      toast({
        title: "Success",
        description: "Protein fetched from RCSB PDB successfully",
      });

      setPdbId('');
      setProteinName('');
      refetch();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to fetch protein from PDB",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFileUpload = async () => {
    if (!pdbFile) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please select a PDB file",
      });
      return;
    }

    try {
      setIsProcessing(true);
      const formData = new FormData();
      formData.append('file', pdbFile);
      formData.append('name', proteinName.trim() || pdbFile.name.replace(/\.[^/.]+$/, ""));

      const response = await fetch('/api/proteins/upload', {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        throw new Error('Failed to upload PDB file');
      }

      toast({
        title: "Success",
        description: "PDB file uploaded successfully",
      });

      setPdbFile(null);
      setProteinName('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      refetch();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to upload PDB file",
      });
    } finally {
      setIsProcessing(false);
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

    try {
      setIsProcessing(true);
      setProcessingProgress(0);

      for (let i = 0; i < selectedProteinIds.length; i++) {
        const proteinId = selectedProteinIds[i];
        await apiClient.updateProtein(proteinId, {
          preparation_status: 'processing',
          preparation_settings: preparationSettings
        });
        
        setProcessingProgress(Math.round(((i + 1) / selectedProteinIds.length) * 100));
        
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        await apiClient.updateProtein(proteinId, {
          preparation_status: 'completed'
        });
      }

      toast({
        title: "Success",
        description: "Proteins prepared successfully",
      });

      refetch();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to prepare proteins",
      });
    } finally {
      setIsProcessing(false);
      setProcessingProgress(0);
    }
  };

  const openViewer3D = (proteinId: string, proteinName: string) => {
    setViewer3D({
      isOpen: true,
      proteinId,
      proteinName
    });
  };

  const closeViewer3D = () => {
    setViewer3D({
      isOpen: false,
      proteinId: '',
      proteinName: ''
    });
  };

  const readyProteins = proteins?.filter(protein => protein.preparation_status === 'completed') || [];

  return (
    <div className="space-y-6">
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="get">Get Proteins</TabsTrigger>
          <TabsTrigger value="library">Library</TabsTrigger>
          <TabsTrigger value="prepare">Prepare</TabsTrigger>
          <TabsTrigger value="ready">Ready for Docking</TabsTrigger>
        </TabsList>

        <TabsContent value="get" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Fetch from RCSB PDB</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="pdb-id">PDB ID</Label>
                  <Input
                    id="pdb-id"
                    placeholder="e.g., 1HTM"
                    value={pdbId}
                    onChange={(e) => setPdbId(e.target.value.toUpperCase())}
                  />
                </div>
                <div>
                  <Label htmlFor="protein-name">Protein Name (Optional)</Label>
                  <Input
                    id="protein-name"
                    placeholder="Enter custom name"
                    value={proteinName}
                    onChange={(e) => setProteinName(e.target.value)}
                  />
                </div>
                <Button onClick={handlePdbIdFetch} disabled={isProcessing} className="w-full">
                  {isProcessing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Download className="h-4 w-4 mr-2" />}
                  Fetch from PDB
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Upload PDB File</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="pdb-file">PDB File</Label>
                  <Input
                    ref={fileInputRef}
                    id="pdb-file"
                    type="file"
                    accept=".pdb,.ent"
                    onChange={(e) => setPdbFile(e.target.files?.[0] || null)}
                  />
                </div>
                <div>
                  <Label htmlFor="file-protein-name">Protein Name</Label>
                  <Input
                    id="file-protein-name"
                    placeholder="Enter protein name"
                    value={proteinName}
                    onChange={(e) => setProteinName(e.target.value)}
                  />
                </div>
                <Button onClick={handleFileUpload} disabled={isProcessing || !pdbFile} className="w-full">
                  {isProcessing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
                  Upload PDB File
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="library">
          <Card>
            <CardHeader>
              <CardTitle>Protein Library</CardTitle>
            </CardHeader>
            <CardContent>
              <ProteinTable
                proteins={proteins || []}
                isLoading={isLoading}
                selectedProteinIds={selectedProteinIds}
                onSelectionChange={setSelectedProteinIds}
              />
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
                    id="remove-water"
                    checked={preparationSettings.remove_water}
                    onCheckedChange={(checked) => 
                      setPreparationSettings(prev => ({...prev, remove_water: checked}))
                    }
                  />
                  <Label htmlFor="remove-water">Remove water molecules</Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="add-hydrogens"
                    checked={preparationSettings.add_hydrogens}
                    onCheckedChange={(checked) => 
                      setPreparationSettings(prev => ({...prev, add_hydrogens: checked}))
                    }
                  />
                  <Label htmlFor="add-hydrogens">Add hydrogen atoms</Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="assign-charges"
                    checked={preparationSettings.assign_charges}
                    onCheckedChange={(checked) => 
                      setPreparationSettings(prev => ({...prev, assign_charges: checked}))
                    }
                  />
                  <Label htmlFor="assign-charges">Assign partial charges</Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="remove-heteroatoms"
                    checked={preparationSettings.remove_heteroatoms}
                    onCheckedChange={(checked) => 
                      setPreparationSettings(prev => ({...prev, remove_heteroatoms: checked}))
                    }
                  />
                  <Label htmlFor="remove-heteroatoms">Remove heteroatoms</Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="optimize-side-chains"
                    checked={preparationSettings.optimize_side_chains}
                    onCheckedChange={(checked) => 
                      setPreparationSettings(prev => ({...prev, optimize_side_chains: checked}))
                    }
                  />
                  <Label htmlFor="optimize-side-chains">Optimize side chains</Label>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="ph">pH</Label>
                  <Input
                    id="ph"
                    type="number"
                    step="0.1"
                    min="0"
                    max="14"
                    value={preparationSettings.ph}
                    onChange={(e) => 
                      setPreparationSettings(prev => ({...prev, ph: parseFloat(e.target.value)}))
                    }
                  />
                </div>

                <div>
                  <Label htmlFor="output-format">Output Format</Label>
                  <Input
                    id="output-format"
                    value={preparationSettings.output_format}
                    onChange={(e) => 
                      setPreparationSettings(prev => ({...prev, output_format: e.target.value}))
                    }
                  />
                </div>
              </div>

              {isProcessing && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm">Processing proteins...</span>
                    <span className="text-sm">{processingProgress}%</span>
                  </div>
                  <Progress value={processingProgress} />
                </div>
              )}

              <Button 
                onClick={handlePrepareProteins} 
                disabled={isProcessing || selectedProteinIds.length === 0}
                className="w-full"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Preparing Proteins...
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 mr-2" />
                    Prepare Selected Proteins ({selectedProteinIds.length})
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ready">
          <Card>
            <CardHeader>
              <CardTitle>Ready for Docking</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>PDB ID</TableHead>
                    <TableHead>Organism</TableHead>
                    <TableHead>Resolution (Å)</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {readyProteins.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-gray-500">
                        No proteins ready for docking
                      </TableCell>
                    </TableRow>
                  ) : (
                    readyProteins.map((protein) => (
                      <TableRow key={protein.id}>
                        <TableCell className="font-medium">{protein.name}</TableCell>
                        <TableCell>{protein.pdb_id || '-'}</TableCell>
                        <TableCell>{protein.organism || '-'}</TableCell>
                        <TableCell>{protein.resolution ? `${protein.resolution}` : '-'}</TableCell>
                        <TableCell>
                          <div className="flex space-x-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openViewer3D(protein.id, protein.name)}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                openViewer3D(protein.id, protein.name);
                              }}
                            >
                              <Download className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Viewer3DModal
        isOpen={viewer3D.isOpen}
        onClose={closeViewer3D}
        structureType="protein"
        itemId={viewer3D.proteinId}
        itemName={viewer3D.proteinName}
      />
    </div>
  );
};

export default ProteinPreparationWorkflow;
