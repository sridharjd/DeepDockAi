
import React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import JobCreationForm from '@/components/JobCreationForm';
import JobMonitor from '@/components/JobMonitor';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Atom, Zap, Target, Activity } from 'lucide-react';

const Docking = () => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-teal-50">
      <div className="container mx-auto px-6 py-8">
        <div className="max-w-6xl mx-auto">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="flex items-center justify-center space-x-3 mb-4">
              <div className="bg-gradient-to-br from-blue-600 to-purple-600 p-3 rounded-xl">
                <Atom className="h-8 w-8 text-white" />
              </div>
              <div>
                <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                  Molecular Docking
                </h1>
              </div>
            </div>
            <p className="text-slate-600 text-lg">
              High-performance molecular docking with AutoDock Vina integration
            </p>
          </div>

          {/* Features Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <Card className="border-0 bg-white/60 backdrop-blur-sm">
              <CardContent className="p-6 text-center">
                <Zap className="h-8 w-8 text-blue-600 mx-auto mb-3" />
                <h3 className="font-semibold mb-2">Fast Processing</h3>
                <p className="text-sm text-gray-600">Optimized algorithms for rapid docking calculations</p>
              </CardContent>
            </Card>
            <Card className="border-0 bg-white/60 backdrop-blur-sm">
              <CardContent className="p-6 text-center">
                <Target className="h-8 w-8 text-green-600 mx-auto mb-3" />
                <h3 className="font-semibold mb-2">High Accuracy</h3>
                <p className="text-sm text-gray-600">Validated binding pose predictions</p>
              </CardContent>
            </Card>
            <Card className="border-0 bg-white/60 backdrop-blur-sm">
              <CardContent className="p-6 text-center">
                <Activity className="h-8 w-8 text-purple-600 mx-auto mb-3" />
                <h3 className="font-semibold mb-2">Real-time Monitoring</h3>
                <p className="text-sm text-gray-600">Track progress and view results instantly</p>
              </CardContent>
            </Card>
          </div>

          <Tabs defaultValue="create" className="space-y-6">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="create">Create Job</TabsTrigger>
              <TabsTrigger value="monitor">Monitor Jobs</TabsTrigger>
            </TabsList>

            <TabsContent value="create" className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <JobCreationForm />
                <Card>
                  <CardHeader>
                    <CardTitle>Docking Parameters</CardTitle>
                    <CardDescription>
                      Configure your molecular docking settings
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-3">
                      <div className="border rounded-lg p-3">
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-medium">Exhaustiveness</span>
                          <Badge variant="secondary">Recommended: 8</Badge>
                        </div>
                        <p className="text-sm text-gray-600">
                          Controls the thoroughness of the search. Higher values increase accuracy but take longer.
                        </p>
                      </div>
                      
                      <div className="border rounded-lg p-3">
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-medium">Number of Modes</span>
                          <Badge variant="secondary">Recommended: 9</Badge>
                        </div>
                        <p className="text-sm text-gray-600">
                          Maximum number of binding modes to generate. More modes provide better coverage.
                        </p>
                      </div>
                      
                      <div className="border rounded-lg p-3">
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-medium">Search Space</span>
                          <Badge variant="outline">Auto-detected</Badge>
                        </div>
                        <p className="text-sm text-gray-600">
                          Binding site coordinates are automatically detected from protein structure.
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="monitor">
              <JobMonitor />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
};

export default Docking;
