import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { CheckCircle, Eye, Download, Atom, Upload, Trash2 } from 'lucide-react';
import { useLigands, Ligand, useCreateLigand, useUpdateLigand, useDeleteLigand, useFetchFromPubChem } from '@/hooks/useLigands';
import { useToast } from '@/hooks/use-toast';
import Viewer3DModal from '@/components/Viewer3DModal';

interface LigandWorkflowProps {
  organizationId?: string;
}

const LigandWorkflow: React.FC<LigandWorkflowProps> = ({ organizationId }) => {
  const [activeTab, setActiveTab] = useState('input');
  const [ligandName, setLigandName] = useState('');
  const [smilesString, setSmilesString] = useState('');
  const [pubChemId, setPubChemId] = useState('');
  const [lipinskiFilter, setLipinskiFilter] = useState(false);
  const [selectedLigands, setSelectedLigands] = useState<string[]>([]);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [selectedViewerData, setSelectedViewerData] = useState<Ligand | null>(null);

  const { data: ligands, isLoading, isError } = useLigands();
  const createLigandMutation = useCreateLigand();
  const updateLigandMutation = useUpdateLigand();
  const deleteLigandMutation = useDeleteLigand();
  const fetchFromPubChemMutation = useFetchFromPubChem();
  const { toast } = useToast();

  useEffect(() => {
    if (createLigandMutation.isError) {
      toast({
        variant: "destructive",
        title: "Error",
        description: createLigandMutation.error?.message || "Failed to create ligand",
      });
    }
    if (updateLigandMutation.isError) {
      toast({
        variant: "destructive",
        title: "Error",
        description: updateLigandMutation.error?.message || "Failed to update ligand",
      });
    }
    if (deleteLigandMutation.isError) {
      toast({
        variant: "destructive",
        title: "Error",
        description: deleteLigandMutation.error?.message || "Failed to delete ligand",
      });
    }
  }, [createLigandMutation.isError, createLigandMutation.error, updateLigandMutation.isError, updateLigandMutation.error, deleteLigandMutation.isError, deleteLigandMutation.error, toast]);

  const handleCreateLigand = async () => {
    if (!ligandName || (!smilesString && !pubChemId)) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please provide a name and either a SMILES string or a PubChem ID.",
      });
      return;
    }

    if (smilesString) {
      createLigandMutation.mutate({
        name: ligandName,
        smiles_string: smilesString,
      });
    } else if (pubChemId) {
      fetchFromPubChemMutation.mutate({ cid: pubChemId, name: ligandName });
    }

    setLigandName('');
    setSmilesString('');
    setPubChemId('');
  };

  const handleSelectLigand = (ligandId: string) => {
    setSelectedLigands((prevSelected) =>
      prevSelected.includes(ligandId)
        ? prevSelected.filter((id) => id !== ligandId)
        : [...prevSelected, ligandId]
    );
  };

  const handleSelectAll = () => {
    if (readyLigands.length === selectedLigands.length) {
      setSelectedLigands([]);
    } else {
      setSelectedLigands(readyLigands.map((ligand) => ligand.id));
    }
  };

  const handleDeleteLigand = (ligandId: string) => {
    deleteLigandMutation.mutate(ligandId);
  };

  const handleDeleteSelected = () => {
    selectedLigands.forEach((ligandId) => {
      deleteLigandMutation.mutate(ligandId);
    });
    setSelectedLigands([]);
  };

  const readyLigands = ligands ? ligands.filter((ligand) => ligand.preparation_status === 'completed') : [];

  return (
    <div className="space-y-6">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList>
          <TabsTrigger value="input">
            <Atom className="h-4 w-4 mr-2" />
            Input Ligand
          </TabsTrigger>
          <TabsTrigger value="ready" disabled={ligands?.length === 0}>
            <CheckCircle className="h-4 w-4 mr-2" />
            Ready for Docking ({readyLigands.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="input" className="space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center">
                <Atom className="h-5 w-5 mr-2 text-teal-600" />
                Input Ligand
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="ligand-name">Ligand Name</Label>
                <Input
                  id="ligand-name"
                  placeholder="e.g., Aspirin"
                  value={ligandName}
                  onChange={(e) => setLigandName(e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="smiles-string">SMILES String</Label>
                <Input
                  id="smiles-string"
                  placeholder="e.g., CC(=O)OC1=CC=CC=C1C(=O)O"
                  value={smilesString}
                  onChange={(e) => setSmilesString(e.target.value)}
                />
              </div>

              <div className="flex items-center space-x-2">
                <div className="grow">
                  <Label htmlFor="pubchem-id">PubChem CID</Label>
                  <Input
                    id="pubchem-id"
                    placeholder="e.g., 2244"
                    value={pubChemId}
                    onChange={(e) => setPubChemId(e.target.value)}
                  />
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    if (pubChemId) {
                      fetchFromPubChemMutation.mutate({ cid: pubChemId, name: ligandName });
                    }
                  }}
                  disabled={!pubChemId}
                >
                  <Database className="h-4 w-4 mr-2" />
                  Fetch from PubChem
                </Button>
              </div>

              <div className="flex items-center space-x-2">
                <Switch id="lipinski-filter" checked={lipinskiFilter} onCheckedChange={setLipinskiFilter} />
                <Label htmlFor="lipinski-filter">Apply Lipinski Filter (Ro5)</Label>
              </div>

              <Button onClick={handleCreateLigand} disabled={createLigandMutation.isPending}>
                <Upload className="h-4 w-4 mr-2" />
                Create Ligand
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ready" className="space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <div className="flex items-center">
                  <CheckCircle className="h-5 w-5 mr-2 text-green-600" />
                  Ready for Docking ({readyLigands.length})
                </div>
                <div className="flex items-center space-x-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleSelectAll}
                    disabled={readyLigands.length === 0}
                  >
                    {selectedLigands.length === readyLigands.length ? 'Unselect All' : 'Select All'}
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={handleDeleteSelected}
                    disabled={selectedLigands.length === 0}
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Delete Selected
                  </Button>
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="text-left py-3 px-2 w-12">
                        <input
                          type="checkbox"
                          checked={selectedLigands.length === readyLigands.length && readyLigands.length > 0}
                          onChange={handleSelectAll}
                          className="rounded"
                        />
                      </th>
                      <th className="text-left py-3 px-2 font-medium text-slate-600">Ligand</th>
                      <th className="text-left py-3 px-2 font-medium text-slate-600">MW</th>
                      <th className="text-left py-3 px-2 font-medium text-slate-600">LogP</th>
                      <th className="text-left py-3 px-2 font-medium text-slate-600">Lipinski</th>
                      <th className="text-left py-3 px-2 font-medium text-slate-600">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {readyLigands.map((ligand) => (
                      <tr key={ligand.id} className="border-b border-slate-100 hover:bg-green-50/50">
                        <td className="py-3 px-2">
                          <input
                            type="checkbox"
                            checked={selectedLigands.includes(ligand.id)}
                            onChange={() => handleSelectLigand(ligand.id)}
                            className="rounded"
                          />
                        </td>
                        <td className="py-3 px-2">
                          <div>
                            <p className="font-medium text-slate-800">{ligand.name}</p>
                            <p className="text-sm text-slate-500">SMILES: {ligand.smiles_string}</p>
                          </div>
                        </td>
                        <td className="py-3 px-2 text-slate-700">
                          {ligand.molecular_weight ? `${ligand.molecular_weight.toFixed(2)} Da` : 'N/A'}
                        </td>
                        <td className="py-3 px-2 text-slate-700">
                          {ligand.logp ? ligand.logp.toFixed(2) : 'N/A'}
                        </td>
                        <td className="py-3 px-2">
                          <Badge className={ligand.lipinski_compliant ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}>
                            {ligand.lipinski_compliant ? 'Pass' : 'Fail'}
                          </Badge>
                        </td>
                        <td className="py-3 px-2">
                          <div className="flex space-x-1">
                            <Button 
                              size="sm" 
                              variant="ghost" 
                              className="h-8 w-8 p-0"
                              onClick={() => {
                                setSelectedViewerData(ligand);
                                setViewerOpen(true);
                              }}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button size="sm" variant="ghost" className="h-8 w-8 p-0">
                              <Download className="h-4 w-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              
              {readyLigands.length === 0 && (
                <div className="text-center py-8">
                  <CheckCircle className="h-12 w-12 text-slate-300 mx-auto mb-4" />
                  <p className="text-slate-500">No ligands ready for docking yet</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Viewer3DModal
        isOpen={viewerOpen}
        onClose={() => setViewerOpen(false)}
        data={selectedViewerData}
        type="ligand"
      />
    </div>
  );
};

export default LigandWorkflow;
