
import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Database, Upload, Settings, Eye } from 'lucide-react';
import { useProteins } from '@/hooks/useProteins';
import FileUploader from '@/components/FileUploader';
import ProteinTable from '@/components/ProteinTable';
import ProteinPreparationWorkflow from '@/components/ProteinPreparationWorkflow';
import ProteinVisualization from '@/components/ProteinVisualization';
import ProteinFilters from '@/components/ProteinFilters';

const ProteinModule = () => {
  const { data: proteins, isLoading } = useProteins();
  const [selectedProtein, setSelectedProtein] = useState(null);
  const [filters, setFilters] = useState({});

  const handleFileUpload = (files: File[]) => {
    console.log('Files uploaded:', files);
    // Handle file upload logic here
  };

  const filteredProteins = proteins?.filter(protein => {
    if (filters.status && protein.preparation_status !== filters.status) return false;
    if (filters.search && !protein.name.toLowerCase().includes(filters.search.toLowerCase())) return false;
    return true;
  }) || [];

  return (
    <div className="space-y-6">
      <Tabs defaultValue="upload" className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="upload" className="flex items-center space-x-2">
            <Upload className="h-4 w-4" />
            <span>Upload</span>
          </TabsTrigger>
          <TabsTrigger value="database" className="flex items-center space-x-2">
            <Database className="h-4 w-4" />
            <span>Database</span>
          </TabsTrigger>
          <TabsTrigger value="preparation" className="flex items-center space-x-2">
            <Settings className="h-4 w-4" />
            <span>Preparation</span>
          </TabsTrigger>
          <TabsTrigger value="visualization" className="flex items-center space-x-2">
            <Eye className="h-4 w-4" />
            <span>Visualization</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="upload" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Upload className="h-5 w-5" />
                <span>Upload Protein Structure</span>
              </CardTitle>
              <CardDescription>
                Upload PDB files from your computer or fetch from RCSB PDB database
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FileUploader
                onFileUpload={handleFileUpload}
                acceptedTypes=".pdb,.pdbx,.cif"
                title="Upload Protein Files"
                description="Drag and drop PDB files or click to browse"
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="database" className="space-y-4">
          <ProteinFilters onFiltersChange={setFilters} />
          <ProteinTable 
            proteins={filteredProteins} 
            isLoading={isLoading}
            onProteinSelect={setSelectedProtein}
          />
        </TabsContent>

        <TabsContent value="preparation" className="space-y-4">
          <ProteinPreparationWorkflow proteins={filteredProteins} />
        </TabsContent>

        <TabsContent value="visualization" className="space-y-4">
          {selectedProtein ? (
            <ProteinVisualization 
              proteinId={selectedProtein.id}
              structureFilePath={selectedProtein.structure_file_path}
              pdbId={selectedProtein.pdb_id}
            />
          ) : (
            <Card>
              <CardContent className="p-8 text-center">
                <p className="text-muted-foreground">Select a protein from the database tab to view its 3D structure</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ProteinModule;
