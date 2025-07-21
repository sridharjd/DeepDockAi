import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription, DialogClose } from '@/components/ui/dialog';
import { Atom, Play, Download, Eye, CheckCircle, AlertCircle, Clock, StopCircle, XCircle } from 'lucide-react';
import { useProteins, useUpdateProtein } from '@/hooks/useProteins';
import { useLigands, useUpdateLigand } from '@/hooks/useLigands';
import { useDockingResults, useRunDocking, useCancelDocking } from '@/hooks/useDocking';
import { formatDistanceToNow } from 'date-fns';

import CombinationsTable from './CombinationsTable';
import AnalysisToolbar from './AnalysisToolbar';
import Viewer3DModal from '@/components/Viewer3DModal';
import JobSummaryPanel from './JobSummaryPanel';
import JobListSidebar from './JobListSidebar';

const Docking = () => {
  const [dockingSettings, setDockingSettings] = useState({
    exhaustiveness: 8,
    num_modes: 9
  });
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [jobName, setJobName] = useState('');
  const [jobNameError, setJobNameError] = useState('');

  const { data: proteins } = useProteins();
  const { data: ligands } = useLigands();
  const { data: dockingResults } = useDockingResults();
  const runDockingMutation = useRunDocking();
  const cancelDockingMutation = useCancelDocking();
  const updateProteinMutation = useUpdateProtein();
  const updateLigandMutation = useUpdateLigand();

  // Filter ready proteins and ligands
  const readyProteins = proteins?.filter(p => p.preparation_status === 'completed' && p.selected) || [];
  const readyLigands = ligands?.filter(l => l.preparation_status === 'completed' && l.selected) || [];

  const handleJobNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newName = e.target.value;
    setJobName(newName);
    if (dockingResults?.some(job => job.name === newName.trim())) {
      setJobNameError('A job with this name already exists.');
    } else {
      setJobNameError('');
    }
  };

  const handleRunDocking = () => {
    if (readyProteins.length === 0 || readyLigands.length === 0 || !jobName || jobNameError) {
      // Add a toast or alert here for feedback
      return;
    }

    const protein_ids = readyProteins.map(p => p.id);
    const ligand_ids = readyLigands.map(l => l.id);

    runDockingMutation.mutate({
      protein_ids,
      ligand_ids,
      docking_settings: dockingSettings,
      job_name: jobName,
    });
  };
  
  const handleRemoveProtein = (proteinId) => {
    updateProteinMutation.mutate({ id: proteinId, data: { selected: false } });
  };
  
  const handleRemoveLigand = (ligandId) => {
    updateLigandMutation.mutate({ id: ligandId, data: { selected: false } });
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

  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [selectedCombination, setSelectedCombination] = useState<any | null>(null);
  const [viewerModalOpen, setViewerModalOpen] = useState(false);
  const [viewerCombinationId, setViewerCombinationId] = useState<string | null>(null);

  const selectedJob = dockingResults?.find(j => j.id === selectedJobId) || (dockingResults?.length ? dockingResults[0] : null);

  const handleJobDeleted = (deletedJobId: string) => {
    if (selectedJobId === deletedJobId) {
      const remainingJobs = dockingResults?.filter(j => j.id !== deletedJobId);
      setSelectedJobId(remainingJobs?.length ? remainingJobs[0].id : null);
    }
  };

  // Handler for 3D visualization of docked complex
  const handleVisualize3D = (combination: any) => {
    setViewerCombinationId(combination.id);
    setViewerModalOpen(true);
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
                        <div key={protein.id} className="flex items-center justify-between space-x-2">
                          <div className="flex items-center space-x-2">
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
                          <button onClick={() => handleRemoveProtein(protein.id)} className="text-red-500 hover:text-red-700">
                            <XCircle className="h-4 w-4" />
                          </button>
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
                        <div key={ligand.id} className="flex items-center justify-between space-x-2">
                           <div className="flex items-center space-x-2">
                            <CheckCircle className="h-4 w-4 text-green-600" />
                            <span className="text-sm">{ligand.name}</span>
                          </div>
                          <button onClick={() => handleRemoveLigand(ligand.id)} className="text-red-500 hover:text-red-700">
                            <XCircle className="h-4 w-4" />
                          </button>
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
                    
                    <Dialog>
                      <DialogTrigger asChild>
                        <Button 
                          disabled={readyProteins.length === 0 || readyLigands.length === 0 || runDockingMutation.isPending}
                          className="bg-gradient-to-r from-purple-600 to-blue-600"
                        >
                          <Play className="h-4 w-4 mr-2" />
                          Run Docking
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Run Docking Job</DialogTitle>
                          <DialogDescription>
                            Please provide a name for this docking job.
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-2">
                          <Label htmlFor="jobName">Job Name</Label>
                          <Input
                            id="jobName"
                            value={jobName}
                            onChange={handleJobNameChange}
                            placeholder="e.g., Target X vs. Top 3 Compounds"
                          />
                          {jobNameError && <p className="text-sm text-red-500">{jobNameError}</p>}
                        </div>
                        <DialogFooter>
                          <DialogClose asChild>
                            <Button
                              onClick={handleRunDocking}
                              disabled={!jobName || !!jobNameError || runDockingMutation.isPending}
                            >
                              {runDockingMutation.isPending ? 'Starting...' : 'Start Docking'}
                            </Button>
                          </DialogClose>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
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
                <div className="flex min-h-screen">
                  <JobListSidebar
                    jobs={dockingResults}
                    selectedJobId={selectedJobId}
                    onSelectJob={setSelectedJobId}
                    isLoading={!dockingResults}
                    onJobDeleted={handleJobDeleted}
                  />
                  <main className="flex-1 p-6 bg-slate-50">
                    {selectedJob ? (
                      <>
                        {/* <h2 className="font-bold text-xl mb-1">{selectedJob?.job_name || selectedJob?.name || `Docking ${selectedJob?.protein_count ?? ''} proteins vs ${selectedJob?.ligand_count ?? ''} ligands`}</h2> */}
                        <JobSummaryPanel job={selectedJob} onJobDeleted={handleJobDeleted} />
                        <AnalysisToolbar job={selectedJob} />
                        <CombinationsTable
                          combinations={selectedJob.combinations}
                          onSelectCombination={handleVisualize3D}
                        />
                        <Viewer3DModal
                          isOpen={viewerModalOpen}
                          onClose={() => setViewerModalOpen(false)}
                          data={{ combinationId: viewerCombinationId }}
                          type="docked-complex"
                        />
                      </>
                    ) : (
                      <div className="text-center text-gray-500 mt-20">No docking jobs found.</div>
                    )}
                  </main>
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
