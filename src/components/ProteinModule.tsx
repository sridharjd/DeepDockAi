
import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useProteins } from '@/hooks/useProteins';
import ProteinPreparationWorkflow from '@/components/ProteinPreparationWorkflow';
import ProteinVisualization from '@/components/ProteinVisualization';

interface ProteinModuleProps {
  organizationId?: string;
}

const ProteinModule: React.FC<ProteinModuleProps> = ({ organizationId }) => {
  const [activeTab, setActiveTab] = useState('workflow');
  const [selectedProteinForVisualization, setSelectedProteinForVisualization] = useState<any>(null);

  const { data: proteins = [], isLoading } = useProteins();

  const handleProteinSelect = (protein: any) => {
    setSelectedProteinForVisualization(protein);
  };

  return (
    <div className="space-y-6">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="workflow">Protein Workflow</TabsTrigger>
          <TabsTrigger value="visualization">Visualization</TabsTrigger>
        </TabsList>

        <TabsContent value="workflow">
          <ProteinPreparationWorkflow 
            organizationId={organizationId}
          />
        </TabsContent>

        <TabsContent value="visualization">
          {selectedProteinForVisualization ? (
            <ProteinVisualization
              proteinId={selectedProteinForVisualization.id}
            />
          ) : (
            <Card>
              <CardContent className="text-center py-8">
                <p className="text-gray-500">Select a protein from the workflow to view its structure</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ProteinModule;
