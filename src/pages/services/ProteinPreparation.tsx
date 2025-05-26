
import React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import ProteinModule from '@/components/ProteinModule';
import ProteinUploadForm from '@/components/ProteinUploadForm';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dna } from 'lucide-react';

const ProteinPreparation = () => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-teal-50">
      <div className="container mx-auto px-6 py-8">
        <div className="max-w-6xl mx-auto">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="flex items-center justify-center space-x-3 mb-4">
              <div className="bg-gradient-to-br from-teal-600 to-blue-600 p-3 rounded-xl">
                <Dna className="h-8 w-8 text-white" />
              </div>
              <div>
                <h1 className="text-3xl font-bold bg-gradient-to-r from-teal-600 to-blue-600 bg-clip-text text-transparent">
                  Protein Preparation
                </h1>
              </div>
            </div>
            <p className="text-slate-600 text-lg">
              Prepare protein structures for molecular docking experiments
            </p>
          </div>

          <Tabs defaultValue="upload" className="space-y-6">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="upload">Upload & Manage</TabsTrigger>
              <TabsTrigger value="prepare">Prepare Structures</TabsTrigger>
            </TabsList>

            <TabsContent value="upload" className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <ProteinUploadForm />
                <Card>
                  <CardHeader>
                    <CardTitle>Quick Start Guide</CardTitle>
                    <CardDescription>
                      Follow these steps to prepare your protein structures
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-start space-x-3">
                        <div className="bg-teal-100 text-teal-700 rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold">1</div>
                        <div>
                          <h4 className="font-medium">Upload Structure</h4>
                          <p className="text-sm text-gray-600">Upload PDB, PDBQT, or MOL2 files</p>
                        </div>
                      </div>
                      <div className="flex items-start space-x-3">
                        <div className="bg-teal-100 text-teal-700 rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold">2</div>
                        <div>
                          <h4 className="font-medium">Configure Settings</h4>
                          <p className="text-sm text-gray-600">Set preparation parameters</p>
                        </div>
                      </div>
                      <div className="flex items-start space-x-3">
                        <div className="bg-teal-100 text-teal-700 rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold">3</div>
                        <div>
                          <h4 className="font-medium">Process Structure</h4>
                          <p className="text-sm text-gray-600">Clean and optimize for docking</p>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="prepare">
              <ProteinModule />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
};

export default ProteinPreparation;
