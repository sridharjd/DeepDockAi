
import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Atom, Database, CheckCircle, Beaker, Play, RotateCcw } from 'lucide-react';
import { useDockingResults, useRunDocking } from '@/hooks/useDocking';
import { useToast } from '@/hooks/use-toast';

const Docking = () => {
  const [dockingSettings, setDockingSettings] = useState({
    exhaustiveness: 8,
    num_modes: 9,
    max_evals: 0,
    energy_range: 3
  });
  
  const { data: dockingResults, isLoading, refetch } = useDockingResults();
  const runDockingMutation = useRunDocking();
  const { toast } = useToast();

  const handleRunDocking = async () => {
    try {
      // This will be updated when we implement the move to docking functionality
      await runDockingMutation.mutateAsync({
        protein_ids: [],
        ligand_ids: [],
        docking_settings: dockingSettings
      });
    } catch (error) {
      console.error('Error running docking:', error);
    }
  };

  const features = [
    'AutoDock Vina integration',
    'Flexible docking parameters',
    'Binding affinity calculation',
    'Multiple pose generation',
    'Result visualization',
    'Batch processing support'
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-teal-50">
      <div className="container mx-auto px-6 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center space-x-3 mb-4">
            <div className="bg-gradient-to-br from-teal-600 to-blue-600 p-3 rounded-xl">
              <Atom className="h-8 w-8 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold bg-gradient-to-r from-teal-600 to-blue-600 bg-clip-text text-transparent">
                Molecular Docking Service
              </h1>
              <p className="text-slate-600">High-performance protein-ligand docking with AutoDock Vina</p>
            </div>
          </div>
          
          <div className="flex items-center space-x-2 mb-6">
            <Badge variant="secondary" className="bg-teal-100 text-teal-700">
              <Database className="h-3 w-3 mr-1" />
              AutoDock Vina
            </Badge>
            <Badge variant="secondary" className="bg-purple-100 text-purple-700">
              <Beaker className="h-3 w-3 mr-1" />
              Flexible Parameters
            </Badge>
            <Badge variant="secondary" className="bg-green-100 text-green-700">
              <CheckCircle className="h-3 w-3 mr-1" />
              Batch Processing
            </Badge>
          </div>
        </div>

        {/* Features Overview */}
        <Card className="mb-8 border-0 bg-white/60 backdrop-blur-sm">
          <CardHeader>
            <CardTitle>Service Features</CardTitle>
            <CardDescription>
              Complete molecular docking pipeline with advanced scoring
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {features.map((feature, index) => (
                <div key={index} className="flex items-center space-x-2">
                  <CheckCircle className="h-4 w-4 text-green-600" />
                  <span className="text-sm text-slate-700">{feature}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Main Content */}
        <Tabs defaultValue="setup" className="space-y-6">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="setup">Docking Setup</TabsTrigger>
            <TabsTrigger value="jobs">Active Jobs</TabsTrigger>
            <TabsTrigger value="results">Results</TabsTrigger>
          </TabsList>

          <TabsContent value="setup">
            <Card className="border-0 bg-white/60 backdrop-blur-sm">
              <CardHeader>
                <CardTitle>Configure Docking Parameters</CardTitle>
                <CardDescription>
                  Set up AutoDock Vina parameters for molecular docking
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <div>
                      <Label htmlFor="exhaustiveness">Exhaustiveness</Label>
                      <Input
                        id="exhaustiveness"
                        type="number"
                        value={dockingSettings.exhaustiveness}
                        onChange={(e) => setDockingSettings({
                          ...dockingSettings,
                          exhaustiveness: parseInt(e.target.value) || 8
                        })}
                        min="1"
                        max="32"
                      />
                    </div>
                    <div>
                      <Label htmlFor="num_modes">Number of Modes</Label>
                      <Input
                        id="num_modes"
                        type="number"
                        value={dockingSettings.num_modes}
                        onChange={(e) => setDockingSettings({
                          ...dockingSettings,
                          num_modes: parseInt(e.target.value) || 9
                        })}
                        min="1"
                        max="20"
                      />
                    </div>
                  </div>
                  <div className="space-y-4">
                    <div>
                      <Label htmlFor="max_evals">Max Evaluations (0 = auto)</Label>
                      <Input
                        id="max_evals"
                        type="number"
                        value={dockingSettings.max_evals}
                        onChange={(e) => setDockingSettings({
                          ...dockingSettings,
                          max_evals: parseInt(e.target.value) || 0
                        })}
                        min="0"
                      />
                    </div>
                    <div>
                      <Label htmlFor="energy_range">Energy Range (kcal/mol)</Label>
                      <Input
                        id="energy_range"
                        type="number"
                        value={dockingSettings.energy_range}
                        onChange={(e) => setDockingSettings({
                          ...dockingSettings,
                          energy_range: parseFloat(e.target.value) || 3
                        })}
                        min="1"
                        max="10"
                        step="0.1"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-center">
                  <Button 
                    onClick={handleRunDocking}
                    disabled={runDockingMutation.isPending}
                    className="bg-gradient-to-r from-teal-600 to-blue-600 hover:from-teal-700 hover:to-blue-700"
                  >
                    {runDockingMutation.isPending ? (
                      <>
                        <RotateCcw className="h-4 w-4 mr-2 animate-spin" />
                        Running Docking...
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4 mr-2" />
                        Run Docking
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="jobs">
            <Card className="border-0 bg-white/60 backdrop-blur-sm">
              <CardHeader>
                <CardTitle>Active Docking Jobs</CardTitle>
                <CardDescription>
                  Monitor running docking calculations
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-center py-8">
                  <Beaker className="h-12 w-12 text-slate-300 mx-auto mb-4" />
                  <p className="text-slate-500">No active jobs</p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="results">
            <Card className="border-0 bg-white/60 backdrop-blur-sm">
              <CardHeader>
                <CardTitle>Docking Results</CardTitle>
                <CardDescription>
                  View completed docking calculations and binding affinities
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="text-center py-8">
                    <RotateCcw className="h-12 w-12 text-slate-300 mx-auto mb-4 animate-spin" />
                    <p className="text-slate-500">Loading results...</p>
                  </div>
                ) : dockingResults && dockingResults.length > 0 ? (
                  <div className="space-y-4">
                    {dockingResults.map((result) => (
                      <div key={result.id} className="border rounded-lg p-4">
                        <div className="flex justify-between items-start">
                          <div>
                            <h3 className="font-medium">{result.protein_name} vs {result.ligand_name}</h3>
                            <p className="text-sm text-slate-500">
                              Status: <Badge className={
                                result.status === 'completed' ? 'bg-green-100 text-green-700' :
                                result.status === 'running' ? 'bg-yellow-100 text-yellow-700' :
                                'bg-red-100 text-red-700'
                              }>
                                {result.status}
                              </Badge>
                            </p>
                            {result.binding_affinity && (
                              <p className="text-sm text-slate-700">
                                Binding Affinity: <strong>{result.binding_affinity} kcal/mol</strong>
                              </p>
                            )}
                          </div>
                          {result.status === 'completed' && (
                            <Button variant="outline" size="sm">
                              View Details
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <Database className="h-12 w-12 text-slate-300 mx-auto mb-4" />
                    <p className="text-slate-500">No results yet</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default Docking;
