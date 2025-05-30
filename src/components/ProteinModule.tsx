
import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useProteins } from '@/hooks/useProteins';
import ProteinUploadForm from '@/components/ProteinUploadForm';
import ProteinFilters from '@/components/ProteinFilters';
import ProteinTable from '@/components/ProteinTable';
import ProteinPreparationWorkflow from '@/components/ProteinPreparationWorkflow';
import ProteinVisualization from '@/components/ProteinVisualization';

interface ProteinModuleProps {
  organizationId?: string;
}

const ProteinModule: React.FC<ProteinModuleProps> = ({ organizationId }) => {
  const [activeTab, setActiveTab] = useState('upload');
  const [filters, setFilters] = useState({
    status: 'all',
    search: '',
  });
  const [selectedProteins, setSelectedProteins] = useState<any[]>([]);
  const [selectedProteinForVisualization, setSelectedProteinForVisualization] = useState<any>(null);

  const { data: proteins = [], isLoading } = useProteins();

  const filteredProteins = proteins.filter(protein => {
    if (filters.status !== 'all' && protein.preparation_status !== filters.status) {
      return false;
    }
    if (filters.search && !protein.name.toLowerCase().includes(filters.search.toLowerCase())) {
      return false;
    }
    return true;
  });

  const handleFiltersChange = (newFilters: any) => {
    setFilters(newFilters);
  };

  const handleProteinSelect = (protein: any) => {
    setSelectedProteins([protein]);
    setSelectedProteinForVisualization(protein);
  };

  const handleFileUpload = (files: File[]) => {
    console.log('Files uploaded:', files);
  };

  return (
    <div className="space-y-6">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="upload">Upload</TabsTrigger>
          <TabsTrigger value="library">Library</TabsTrigger>
          <TabsTrigger value="preparation">Preparation</TabsTrigger>
          <TabsTrigger value="visualization">Visualization</TabsTrigger>
        </TabsList>

        <TabsContent value="upload">
          <ProteinUploadForm 
            onFileUpload={handleFileUpload}
            organizationId={organizationId}
          />
        </TabsContent>

        <TabsContent value="library">
          <ProteinFilters onFiltersChange={handleFiltersChange} />
          <ProteinTable
            proteins={filteredProteins}
            isLoading={isLoading}
            onProteinSelect={handleProteinSelect}
          />
        </TabsContent>

        <TabsContent value="preparation">
          <ProteinPreparationWorkflow 
            organizationId={organizationId}
          />
        </TabsContent>

        <TabsContent value="visualization">
          {selectedProteinForVisualization ? (
            <ProteinVisualization
              proteinId={selectedProteinForVisualization.id}
              pdbId={selectedProteinForVisualization.pdb_id}
            />
          ) : (
            <Card>
              <CardContent className="text-center py-8">
                <p className="text-gray-500">Select a protein from the library to view its structure</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ProteinModule;
