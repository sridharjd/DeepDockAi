
import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { Play, Settings, Eye, Trash2, CheckCircle, Clock, Target } from 'lucide-react';
import { useProteins } from '@/hooks/useProteins';
import { useLigands } from '@/hooks/useLigands';
import { useJobs } from '@/hooks/useJobs';
import JobCreationForm from '@/components/JobCreationForm';
import { Progress } from '@/components/ui/progress';

const Docking = () => {
  const { data: proteins = [] } = useProteins();
  const { data: ligands = [] } = useLigands();
  const { data: jobs = [] } = useJobs();
  
  const [selectedProteins, setSelectedProteins] = useState<string[]>([]);
  const [selectedLigands, setSelectedLigands] = useState<string[]>([]);
  const [isJobFormOpen, setIsJobFormOpen] = useState(false);

  const readyProteins = proteins.filter(p => p.preparation_status === 'completed');
  const readyLigands = ligands.filter(l => l.preparation_status === 'completed');

  const handleSelectProtein = (proteinId: string, checked: boolean) => {
    if (checked) {
      setSelectedProteins(prev => [...prev, proteinId]);
    } else {
      setSelectedProteins(prev => prev.filter(id => id !== proteinId));
    }
  };

  const handleSelectLigand = (ligandId: string, checked: boolean) => {
    if (checked) {
      setSelectedLigands(prev => [...prev, ligandId]);
    } else {
      setSelectedLigands(prev => prev.filter(id => id !== ligandId));
    }
  };

  const canCreateJob = selectedProteins.length > 0 && selectedLigands.length > 0;

  const features = [
    'AutoDock Vina integration',
    'Multiple conformer generation',
    'Binding affinity prediction',
    'Result visualization',
    'Batch processing',
    'Grid-based docking'
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-teal-50">
      <div className="container mx-auto px-6 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center space-x-3 mb-4">
            <div className="bg-gradient-to-br from-teal-600 to-blue-600 p-3 rounded-xl">
              <Target className="h-8 w-8 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold bg-gradient-to-r from-teal-600 to-blue-600 bg-clip-text text-transparent">
                Molecular Docking Service
              </h1>
              <p className="text-slate-600">High-throughput molecular docking and screening</p>
            </div>
          </div>
          
          <div className="flex items-center space-x-2 mb-6">
            <Badge variant="secondary" className="bg-teal-100 text-teal-700">
              <Target className="h-3 w-3 mr-1" />
              AutoDock Vina
            </Badge>
            <Badge variant="secondary" className="bg-purple-100 text-purple-700">
              <Settings className="h-3 w-3 mr-1" />
              Grid-based
            </Badge>
            <Badge variant="secondary" className="bg-green-100 text-green-700">
              <CheckCircle className="h-3 w-3 mr-1" />
              Automated
            </Badge>
          </div>
        </div>

        {/* Features Overview */}
        <Card className="mb-8 border-0 bg-white/60 backdrop-blur-sm">
          <CardHeader>
            <CardTitle>Service Features</CardTitle>
            <CardDescription>
              Complete molecular docking pipeline with AutoDock Vina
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
            <TabsTrigger value="jobs">Jobs ({jobs.length})</TabsTrigger>
            <TabsTrigger value="results">Results</TabsTrigger>
          </TabsList>

          <TabsContent value="setup" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Proteins Selection */}
              <Card>
                <CardHeader>
                  <CardTitle>Select Proteins ({selectedProteins.length} selected)</CardTitle>
                </CardHeader>
                <CardContent>
                  {readyProteins.length === 0 ? (
                    <div className="text-center py-4 text-gray-500">
                      No prepared proteins available
                    </div>
                  ) : (
                    <div className="max-h-96 overflow-y-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-12"></TableHead>
                            <TableHead>Name</TableHead>
                            <TableHead>PDB ID</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {readyProteins.map((protein) => (
                            <TableRow key={protein.id}>
                              <TableCell>
                                <Checkbox
                                  checked={selectedProteins.includes(protein.id)}
                                  onCheckedChange={(checked) => 
                                    handleSelectProtein(protein.id, checked as boolean)
                                  }
                                />
                              </TableCell>
                              <TableCell className="font-medium">{protein.name}</TableCell>
                              <TableCell>{protein.pdb_id || 'N/A'}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Ligands Selection */}
              <Card>
                <CardHeader>
                  <CardTitle>Select Ligands ({selectedLigands.length} selected)</CardTitle>
                </CardHeader>
                <CardContent>
                  {readyLigands.length === 0 ? (
                    <div className="text-center py-4 text-gray-500">
                      No prepared ligands available
                    </div>
                  ) : (
                    <div className="max-h-96 overflow-y-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-12"></TableHead>
                            <TableHead>Name</TableHead>
                            <TableHead>Formula</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {readyLigands.map((ligand) => (
                            <TableRow key={ligand.id}>
                              <TableCell>
                                <Checkbox
                                  checked={selectedLigands.includes(ligand.id)}
                                  onCheckedChange={(checked) => 
                                    handleSelectLigand(ligand.id, checked as boolean)
                                  }
                                />
                              </TableCell>
                              <TableCell className="font-medium">{ligand.name}</TableCell>
                              <TableCell>{ligand.molecular_formula || 'N/A'}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Create Job Button */}
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-semibold">Ready to Dock</h3>
                    <p className="text-sm text-gray-600">
                      {selectedProteins.length} proteins × {selectedLigands.length} ligands = {selectedProteins.length * selectedLigands.length} docking calculations
                    </p>
                  </div>
                  <Button
                    onClick={() => setIsJobFormOpen(true)}
                    disabled={!canCreateJob}
                    size="lg"
                  >
                    <Play className="h-4 w-4 mr-2" />
                    Create Docking Job
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="jobs" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Docking Jobs</CardTitle>
              </CardHeader>
              <CardContent>
                {jobs.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    No docking jobs found
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Progress</TableHead>
                        <TableHead>Created</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {jobs.map((job) => (
                        <TableRow key={job.id}>
                          <TableCell className="font-medium">{job.name}</TableCell>
                          <TableCell>{job.job_type}</TableCell>
                          <TableCell>
                            <Badge variant={
                              job.status === 'completed' ? 'default' :
                              job.status === 'running' ? 'secondary' :
                              job.status === 'failed' ? 'destructive' : 'outline'
                            }>
                              {job.status}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center space-x-2">
                              <Progress value={job.progress} className="w-16" />
                              <span className="text-sm">{job.progress}%</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            {new Date(job.created_at).toLocaleDateString()}
                          </TableCell>
                          <TableCell>
                            <div className="flex space-x-2">
                              <Button size="sm" variant="ghost">
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button size="sm" variant="ghost">
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="results" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Docking Results</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-center py-8 text-gray-500">
                  No results available yet
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <JobCreationForm
          open={isJobFormOpen}
          onOpenChange={setIsJobFormOpen}
          selectedProteins={selectedProteins}
          selectedLigands={selectedLigands}
        />
      </div>
    </div>
  );
};

export default Docking;
