
import React, { useState, useEffect, useRef } from 'react';
import  io from 'socket.io-client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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
import { useLigands } from '@/hooks/useLigands';
import { apiClient } from '@/lib/api';
import LigandTable from './LigandTable';
import Viewer3DModal from './Viewer3DModal';

const LigandWorkflow = () => {
  const { data: ligands, isLoading, refetch } = useLigands();
  const { toast } = useToast();
  
  const [activeTab, setActiveTab] = useState('get');
  const [selectedLigandIds, setSelectedLigandIds] = useState<string[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingProgress, setProcessingProgress] = useState(0);
  const [pubchemId, setPubchemId] = useState('');
  const [ligandName, setLigandName] = useState('');
  const [smilesInput, setSmilesInput] = useState('');
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [preparationSettings, setPreparationSettings] = useState({
    calculate_properties: true,
    generate_conformers: true,
    optimize_geometry: true,
    assign_charges: true,
    ph: 7.4,
    max_conformers: 10
  });
  const [viewer3D, setViewer3D] = useState<{
    isOpen: boolean;
    ligandId: string;
    ligandName: string;
    smilesString?: string;
  }>({
    isOpen: false,
    ligandId: '',
    ligandName: ''
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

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
      setIsProcessing(true);
      await apiClient.fetchLigandFromPubChemPost({
        cid: pubchemId.trim(),
        name: ligandName.trim() || undefined
      });

      toast({
        title: "Success",
        description: "Ligand fetched from PubChem successfully",
      });

      setPubchemId('');
      setLigandName('');
      refetch();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to fetch ligand from PubChem",
      });
    } finally {
      setIsProcessing(false);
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
      setIsProcessing(true);
      await apiClient.createLigand({
        name: ligandName.trim() || `SMILES_${Date.now()}`,
        smiles_string: smilesInput.trim()
      });

      toast({
        title: "Success",
        description: "Ligand created from SMILES successfully",
      });

      setSmilesInput('');
      setLigandName('');
      refetch();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to create ligand from SMILES",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCsvUpload = async () => {
    if (!csvFile) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please select a CSV file",
      });
      return;
    }

    try {
      setIsProcessing(true);
      const formData = new FormData();
      formData.append('file', csvFile);

      const response = await fetch('/api/ligands/upload-csv', {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        throw new Error('Failed to upload CSV');
      }

      toast({
        title: "Success",
        description: "CSV file processed successfully",
      });

      setCsvFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      refetch();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to process CSV file",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const downloadSampleCsv = () => {
    const sampleData = `name,smiles,pubchem_id
Aspirin,CC(=O)OC1=CC=CC=C1C(=O)O,2244
Caffeine,CN1C=NC2=C1C(=O)N(C(=O)N2C)C,2519
Ibuprofen,CC(C)CC1=CC=C(C=C1)C(C)C(=O)O,3672`;
    
    const blob = new Blob([sampleData], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sample_ligands.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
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
      setIsProcessing(true);
      setProcessingProgress(0);

      const socket = io('ws://localhost:5000');
      
      socket.on('ligand_progress', (data) => {
        setProcessingProgress(data.progress);
      });

      await apiClient.processLigands({
        ligand_ids: selectedLigandIds,
        preparation_settings: preparationSettings
      });

      toast({
        title: "Success",
        description: "Ligands prepared successfully",
      });

      refetch();
      socket.disconnect();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to prepare ligands",
      });
    } finally {
      setIsProcessing(false);
      setProcessingProgress(0);
    }
  };

  const openViewer3D = (ligandId: string, ligandName: string, smilesString?: string) => {
    setViewer3D({
      isOpen: true,
      ligandId,
      ligandName,
      smilesString
    });
  };

  const closeViewer3D = () => {
    setViewer3D({
      isOpen: false,
      ligandId: '',
      ligandName: ''
    });
  };

  const readyLigands = ligands?.filter(ligand => ligand.preparation_status === 'completed') || [];

  return (
    <div className="space-y-6">
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="get">Get Ligands</TabsTrigger>
          <TabsTrigger value="library">Library</TabsTrigger>
          <TabsTrigger value="prepare">Prepare</TabsTrigger>
          <TabsTrigger value="ready">Ready for Docking</TabsTrigger>
        </TabsList>

        <TabsContent value="get" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Fetch from PubChem</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="pubchem-id">PubChem CID</Label>
                  <Input
                    id="pubchem-id"
                    placeholder="e.g., 2244 (Aspirin)"
                    value={pubchemId}
                    onChange={(e) => setPubchemId(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="ligand-name">Ligand Name (Optional)</Label>
                  <Input
                    id="ligand-name"
                    placeholder="Enter custom name"
                    value={ligandName}
                    onChange={(e) => setLigandName(e.target.value)}
                  />
                </div>
                <Button onClick={handlePubChemFetch} disabled={isProcessing} className="w-full">
                  {isProcessing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Download className="h-4 w-4 mr-2" />}
                  Fetch from PubChem
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Input SMILES</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="smiles-input">SMILES String</Label>
                  <Textarea
                    id="smiles-input"
                    placeholder="e.g., CC(=O)OC1=CC=CC=C1C(=O)O"
                    value={smilesInput}
                    onChange={(e) => setSmilesInput(e.target.value)}
                    rows={3}
                  />
                </div>
                <div>
                  <Label htmlFor="smiles-name">Ligand Name</Label>
                  <Input
                    id="smiles-name"
                    placeholder="Enter ligand name"
                    value={ligandName}
                    onChange={(e) => setLigandName(e.target.value)}
                  />
                </div>
                <Button onClick={handleSmilesSubmit} disabled={isProcessing} className="w-full">
                  {isProcessing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Play className="h-4 w-4 mr-2" />}
                  Create from SMILES
                </Button>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                CSV/Excel Upload
                <Button variant="outline" size="sm" onClick={downloadSampleCsv}>
                  <Download className="h-4 w-4 mr-2" />
                  Sample CSV
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="csv-upload">Upload CSV/Excel File</Label>
                <Input
                  ref={fileInputRef}
                  id="csv-upload"
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                />
                <p className="text-sm text-gray-500 mt-1">
                  Expected columns: name, smiles, pubchem_id (optional)
                </p>
              </div>
              <Button onClick={handleCsvUpload} disabled={isProcessing || !csvFile} className="w-full">
                {isProcessing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
                Process CSV File
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="library">
          <Card>
            <CardHeader>
              <CardTitle>Ligand Library</CardTitle>
            </CardHeader>
            <CardContent>
              <LigandTable
                ligands={ligands || []}
                isLoading={isLoading}
                selectedLigandIds={selectedLigandIds}
                onSelectionChange={setSelectedLigandIds}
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
                    id="calculate-properties"
                    checked={preparationSettings.calculate_properties}
                    onCheckedChange={(checked) => 
                      setPreparationSettings(prev => ({...prev, calculate_properties: checked}))
                    }
                  />
                  <Label htmlFor="calculate-properties">Calculate molecular properties</Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="generate-conformers"
                    checked={preparationSettings.generate_conformers}
                    onCheckedChange={(checked) => 
                      setPreparationSettings(prev => ({...prev, generate_conformers: checked}))
                    }
                  />
                  <Label htmlFor="generate-conformers">Generate 3D conformers</Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="optimize-geometry"
                    checked={preparationSettings.optimize_geometry}
                    onCheckedChange={(checked) => 
                      setPreparationSettings(prev => ({...prev, optimize_geometry: checked}))
                    }
                  />
                  <Label htmlFor="optimize-geometry">Optimize geometry</Label>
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
                  <Label htmlFor="max-conformers">Max Conformers</Label>
                  <Input
                    id="max-conformers"
                    type="number"
                    min="1"
                    max="100"
                    value={preparationSettings.max_conformers}
                    onChange={(e) => 
                      setPreparationSettings(prev => ({...prev, max_conformers: parseInt(e.target.value)}))
                    }
                  />
                </div>
              </div>

              {isProcessing && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm">Processing ligands...</span>
                    <span className="text-sm">{processingProgress}%</span>
                  </div>
                  <Progress value={processingProgress} />
                </div>
              )}

              <Button 
                onClick={handlePrepareLigands} 
                disabled={isProcessing || selectedLigandIds.length === 0}
                className="w-full"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Preparing Ligands...
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 mr-2" />
                    Prepare Selected Ligands ({selectedLigandIds.length})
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
                    <TableHead>SMILES</TableHead>
                    <TableHead>Molecular Formula</TableHead>
                    <TableHead>MW (Da)</TableHead>
                    <TableHead>LogP</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {readyLigands.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-gray-500">
                        No ligands ready for docking
                      </TableCell>
                    </TableRow>
                  ) : (
                    readyLigands.map((ligand) => (
                      <TableRow key={ligand.id}>
                        <TableCell className="font-medium">{ligand.name}</TableCell>
                        <TableCell className="max-w-xs truncate font-mono text-sm">
                          {ligand.smiles_string || '-'}
                        </TableCell>
                        <TableCell>{ligand.molecular_formula || '-'}</TableCell>
                        <TableCell>{ligand.molecular_weight ? `${ligand.molecular_weight.toFixed(2)}` : '-'}</TableCell>
                        <TableCell>{ligand.logp ? `${ligand.logp.toFixed(2)}` : '-'}</TableCell>
                        <TableCell>
                          <div className="flex space-x-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openViewer3D(ligand.id, ligand.name, ligand.smiles_string)}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                // Download functionality will be handled in the modal
                                openViewer3D(ligand.id, ligand.name, ligand.smiles_string);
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
        structureType="ligand"
        itemId={viewer3D.ligandId}
        itemName={viewer3D.ligandName}
        smilesString={viewer3D.smilesString}
      />
    </div>
  );
};

export default LigandWorkflow;
