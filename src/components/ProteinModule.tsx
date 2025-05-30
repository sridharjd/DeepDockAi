
import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useProteins } from '@/hooks/useProteins';
import ProteinPreparationWorkflow from '@/components/ProteinPreparationWorkflow';

interface ProteinModuleProps {
  organizationId?: string;
}

const ProteinModule: React.FC<ProteinModuleProps> = ({ organizationId }) => {
  const [activeTab, setActiveTab] = useState('workflow');
  
  return (
    <div className="space-y-6">
      <ProteinPreparationWorkflow 
        organizationId={organizationId}
      />
    </div>
  );
};

export default ProteinModule;
