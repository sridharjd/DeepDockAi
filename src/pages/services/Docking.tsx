import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Atom, Play, Download, Eye, CheckCircle, AlertCircle, Clock, StopCircle } from 'lucide-react';
import { useProteins } from '@/hooks/useProteins';
import { useLigands } from '@/hooks/useLigands';
import { useDockingResults, useRunDocking, useCancelDocking } from '@/hooks/useDocking';
import { formatDistanceToNow } from 'date-fns';

const Docking = () => {
  const [dockingSettings, setDockingSettings] = useState({
    exhaustiveness: 8,
    num_modes: 9
  });
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const { data: proteins } = useProteins();
  const { data: ligands } = useLigands();
  const { data: dockingResults } = useDockingResults();
  const runDockingMutation = useRunDocking();
  const cancelDockingMutation = useCancelDocking();

  // Filter ready proteins and ligands
  const readyProteins = proteins?.filter(p => p.preparation_status === 'completed' && p.selected) || [];
  const readyLigands = ligands?.filter(l => l.preparation_status === 'completed' && l.selected) || [];

  const handleRunDocking = () => {
    if (readyProteins.length === 0 || readyLigands.length === 0) {
      return;
    }

    const protein_ids = readyProteins.map(p => p.id);
    const ligand_ids = readyLigands.map(l => l.id);

    runDockingMutation.mutate({
      protein_ids,
      ligand_ids,
      docking_settings: dockingSettings
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-green-100 text-green-800';
      case 'running': return 'bg-blue-100 text-blue-800';
      case 'failed': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed': return <CheckCircle className="h-4 w-4" />;
      case 'running': return <Clock className="h-4 w-4" />;
      case 'failed': return <AlertCircle className="h-4 w-4" />;
      default: return <Clock className="h-4 w-4" />;
    }
  };

  const getStepColor = (step: string) => {
    switch (step) {
      case 'initialization': return 'text-blue-600';
      case 'setup': return 'text-purple-600';
      case 'ligand_preparation': return 'text-green-600';
      case 'configuration': return 'text-yellow-600';
      case 'docking': return 'text-orange-600';
      case 'results': return 'text-indigo-600';
      case 'cleanup': return 'text-gray-600';
      case 'completed': return 'text-green-600';
      default: return 'text-gray-600';
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-teal-50">
      <div className="container mx-auto px-6 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center space-x-3 mb-4">
            <div className="bg-gradient-to-br from-purple-600 to-blue-600 p-3 rounded-xl">
              <Atom className="h-8 w-8 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
                Molecular Docking Service
              </h1>
              <p className="text-slate-600">AutoDock Vina-powered molecular docking</p>
            </div>
          </div>
        </div>

        <Tabs defaultValue="setup" className="space-y-6">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="setup">Docking Setup</TabsTrigger>
            <TabsTrigger value="results">Docking Results</TabsTrigger>
            <TabsTrigger value="analysis">Analysis</TabsTrigger>
          </TabsList>

          <TabsContent value="setup" className="space-y-6">
            {/* Selected Items Overview */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <span>Selected Proteins</span>
                    <Badge variant="secondary">{readyProteins.length}</Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {readyProteins.length === 0 ? (
                      <p className="text-gray-500 text-sm">No proteins selected for docking</p>
                    ) : (
                      readyProteins.map(protein => (
                        <div key={protein.id} className="flex items-center space-x-2">
                          <CheckCircle className="h-4 w-4 text-green-600" />
                          <span className="text-sm">
                            {protein.name}
                            {protein.pocket_ids && protein.pocket_ids.length > 0 && (
                              <span className="ml-2 text-xs text-blue-600">
                                ({protein.pocket_ids.length} pocket{protein.pocket_ids.length > 1 ? 's' : ''} selected)
                              </span>
                            )}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <span>Selected Ligands</span>
                    <Badge variant="secondary">{readyLigands.length}</Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {readyLigands.length === 0 ? (
                      <p className="text-gray-500 text-sm">No ligands selected for docking</p>
                    ) : (
                      readyLigands.map(ligand => (
                        <div key={ligand.id} className="flex items-center space-x-2">
                          <CheckCircle className="h-4 w-4 text-green-600" />
                          <span className="text-sm">{ligand.name}</span>
                        </div>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Docking Controls */}
            <Card>
              <CardHeader>
                <CardTitle>Docking Configuration</CardTitle>
                <CardDescription>
                  Configure AutoDock Vina parameters for molecular docking
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Total Combinations</Label>
                    <div className="text-2xl font-bold text-purple-600">
                      {readyProteins.length * readyLigands.length}
                    </div>
                  </div>
                  <div className="flex items-end space-x-2">
                    <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
                      <DialogTrigger asChild>
                        <Button variant="outline">Configure Settings</Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Docking Settings</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-4">
                          <div>
                            <Label htmlFor="exhaustiveness">Exhaustiveness</Label>
                            <Input
                              id="exhaustiveness"
                              type="number"
                              min="1"
                              max="32"
                              value={dockingSettings.exhaustiveness}
                              onChange={(e) => setDockingSettings({
                                ...dockingSettings,
                                exhaustiveness: parseInt(e.target.value)
                              })}
                            />
                          </div>
                          <div>
                            <Label htmlFor="num_modes">Number of Modes</Label>
                            <Input
                              id="num_modes"
                              type="number"
                              min="1"
                              max="100"
                              value={dockingSettings.num_modes}
                              onChange={(e) => setDockingSettings({
                                ...dockingSettings,
                                num_modes: parseInt(e.target.value)
                              })}
                            />
                          </div>
                          <Button onClick={() => setIsSettingsOpen(false)}>
                            Save Settings
                          </Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                    
                    <Button 
                      onClick={handleRunDocking}
                      disabled={readyProteins.length === 0 || readyLigands.length === 0 || runDockingMutation.isPending}
                      className="bg-gradient-to-r from-purple-600 to-blue-600"
                    >
                      <Play className="h-4 w-4 mr-2" />
                      {runDockingMutation.isPending ? 'Starting...' : 'Run Docking'}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="results" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Docking Results</CardTitle>
                <CardDescription>
                  View and download molecular docking results
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {!dockingResults || dockingResults.length === 0 ? (
                    <div className="text-center py-8 text-gray-500">
                      No docking results yet. Run your first docking job to see results here.
                    </div>
                  ) : (
                    dockingResults.map((job) => (
                      <div key={job.id} className="border rounded-lg p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="font-semibold">
                              {job.name}
                            </h3>
                            <p className="text-sm text-gray-500">
                              Started {formatDistanceToNow(new Date(job.created_at), { addSuffix: true })}
                            </p>
                          </div>
                          <div className="flex items-center space-x-2">
                            <Badge className={getStatusColor(job.status)}>
                              {getStatusIcon(job.status)}
                              <span className="ml-1">{job.status.toUpperCase()}</span>
                            </Badge>
                          </div>
                        </div>

                        {job.status === 'running' && (
                          <div className="space-y-2">
                            <div className="flex justify-between text-sm">
                              <span>Overall Progress</span>
                              <span>{job.progress}%</span>
                            </div>
                            <Progress value={job.progress} className="w-full" />
                            <p className="text-sm text-gray-500">
                              ({job.completed_combinations || 0} / {job.total_combinations || 0} combinations completed)
                            </p>
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => cancelDockingMutation.mutate(job.id)}
                              className="w-full"
                            >
                              <StopCircle className="h-4 w-4 mr-2" />
                              Cancel Docking Job
                            </Button>
                          </div>
                        )}

                        {job.status === 'completed' && (
                          <div className="bg-green-50 border border-green-200 rounded p-3">
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-medium">Job Completed:</span>
                              <span className="text-lg font-bold text-green-700">
                                All {job.total_combinations} combinations processed.
                              </span>
                            </div>
                          </div>
                        )}

                        {job.status === 'failed' && job.error_message && (
                          <div className="bg-red-50 border border-red-200 rounded p-3">
                            <p className="text-sm text-red-700">Job Failed: {job.error_message}</p>
                          </div>
                        )}

                        {job.combinations && job.combinations.length > 0 && (
                          <div className="space-y-2 mt-4">
                            <h4 className="font-semibold text-md">Combinations:</h4>
                            {job.combinations.map((combination) => (
                              <div key={combination.id} className="border rounded-lg p-3 bg-gray-50">
                                <div className="flex items-center justify-between mb-2">
                                  <h5 className="font-medium">
                                    {combination.protein_name} vs {combination.ligand_name}
                                  </h5>
                                  <Badge className={getStatusColor(combination.status)}>
                                    {getStatusIcon(combination.status)}
                                    <span className="ml-1">{combination.status.toUpperCase()}</span>
                                  </Badge>
                                </div>
                                
                                {combination.status === 'running' && (
                                  <Progress value={combination.progress} className="w-full" />
                                )}

                                {combination.status === 'completed' && (
                                  <div className="flex items-center justify-between mt-2">
                                    <span className="text-sm font-medium">Best Binding Affinity:</span>
                                    <span className="text-base font-bold text-green-700">
                                      {Number.isFinite(Number(combination.binding_affinity)) ? 
                                        `${Number(combination.binding_affinity).toFixed(2)} kcal/mol` : 
                                        'N/A'}
                                    </span>
                                  </div>
                                )}

                                {combination.status === 'failed' && combination.error_message && (
                                  <div className="text-sm text-red-700 mt-2">
                                    Error: {combination.error_message}
                                  </div>
                                )}

                                {combination.status === 'completed' && combination.poses && combination.poses.length > 0 && (
                                  <div className="flex gap-2 mt-2">
                                    <Button variant="outline" size="sm">
                                      <Eye className="h-4 w-4 mr-2" />
                                      View 3D Structure
                                    </Button>
                                    <Button variant="outline" size="sm">
                                      <Download className="h-4 w-4 mr-2" />
                                      Download PDBQT
                                    </Button>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="analysis">
            <Card>
              <CardHeader>
                <CardTitle>Docking Analysis</CardTitle>
                <CardDescription>
                  Analyze and compare docking results
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-center py-8 text-gray-500">
                  Analysis tools will be available here once docking results are generated.
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default Docking;
