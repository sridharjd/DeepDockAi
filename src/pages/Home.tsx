
import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { FileText, Search, Upload, Atom, Dna, ArrowRight, CheckCircle, Clock, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import LigandModule from '@/components/LigandModule';
import ProteinModule from '@/components/ProteinModule';
import DashboardStats from '@/components/DashboardStats';

const Home = () => {
  // Workflow steps
  const workflowSteps = [
    {
      step: 1,
      title: "Prepare Proteins",
      description: "Upload PDB IDs or structures",
      icon: Dna,
      route: "/services/protein-preparation",
      status: "ready",
      color: "blue"
    },
    {
      step: 2,
      title: "Prepare Ligands",
      description: "Process compounds from PubChem",
      icon: Atom,
      route: "/services/ligand-preparation",
      status: "ready",
      color: "teal"
    },
    {
      step: 3,
      title: "Run Docking",
      description: "Execute virtual screening",
      icon: Search,
      route: "/services/docking",
      status: "pending",
      color: "purple"
    }
  ];

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed': return <CheckCircle className="h-4 w-4 text-green-600" />;
      case 'running': return <Clock className="h-4 w-4 text-orange-600" />;
      case 'ready': return <Play className="h-4 w-4 text-blue-600" />;
      default: return <Clock className="h-4 w-4 text-gray-400" />;
    }
  };

  const getStatusBadge = (status: string) => {
    const variants = {
      completed: "bg-green-100 text-green-700",
      running: "bg-orange-100 text-orange-700",
      ready: "bg-blue-100 text-blue-700",
      pending: "bg-gray-100 text-gray-700"
    };
    return variants[status as keyof typeof variants] || variants.pending;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-teal-50">
      {/* Main Content */}
      <main className="container mx-auto px-6 py-8">
        {/* Dashboard Stats */}
        <DashboardStats />

        {/* Welcome Hero Section */}
        <div className="mb-8">
          <Card className="border-0 bg-gradient-to-r from-blue-600 to-teal-600 text-white overflow-hidden relative">
            <CardContent className="p-8">
              <div className="flex items-center justify-between relative z-10">
                <div className="max-w-2xl">
                  <h2 className="text-3xl font-bold mb-2">Welcome to MolDock Pro</h2>
                  <p className="text-blue-100 mb-6 text-lg">
                    Complete molecular docking pipeline with automated ligand and protein preparation. 
                    Follow the workflow below to start your virtual screening project.
                  </p>
                  <div className="flex space-x-4">
                    <Link to="/services/protein-preparation">
                      <Button variant="secondary" className="bg-white text-blue-600 hover:bg-blue-50">
                        <Upload className="h-4 w-4 mr-2" />
                        Start Workflow
                      </Button>
                    </Link>
                    <Link to="/about/team">
                      <Button variant="outline" className="border-white text-white hover:bg-white/10">
                        Learn More
                      </Button>
                    </Link>
                  </div>
                </div>
                <div className="hidden lg:block">
                  <div className="relative">
                    <div className="w-32 h-32 bg-white/20 rounded-full flex items-center justify-center backdrop-blur-sm">
                      <Dna className="h-16 w-16 text-white" />
                    </div>
                    <div className="absolute -top-4 -right-4 w-20 h-20 bg-white/10 rounded-full"></div>
                    <div className="absolute -bottom-6 -left-6 w-16 h-16 bg-white/10 rounded-full"></div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Workflow Steps */}
        <div className="mb-8">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center">
                <ArrowRight className="h-5 w-5 mr-2 text-blue-600" />
                Molecular Docking Workflow
              </CardTitle>
              <CardDescription>
                Follow these steps to complete your molecular docking analysis
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {workflowSteps.map((step, index) => (
                  <div key={step.step} className="relative">
                    <Card className="border-2 border-transparent hover:border-blue-200 transition-all duration-200">
                      <CardContent className="p-6">
                        <div className="flex items-start justify-between mb-4">
                          <div className={`w-12 h-12 rounded-lg bg-${step.color}-100 flex items-center justify-center`}>
                            <step.icon className={`h-6 w-6 text-${step.color}-600`} />
                          </div>
                          <div className="flex items-center space-x-2">
                            {getStatusIcon(step.status)}
                            <Badge variant="secondary" className={getStatusBadge(step.status)}>
                              {step.status.charAt(0).toUpperCase() + step.status.slice(1)}
                            </Badge>
                          </div>
                        </div>
                        <h3 className="font-semibold text-slate-800 mb-2">{step.title}</h3>
                        <p className="text-sm text-slate-600 mb-4">{step.description}</p>
                        <Link to={step.route}>
                          <Button 
                            className="w-full" 
                            variant={step.status === 'ready' ? 'default' : 'outline'}
                            disabled={step.status === 'pending'}
                          >
                            {step.status === 'ready' ? 'Start' : 
                             step.status === 'completed' ? 'View Results' : 
                             step.status === 'running' ? 'View Progress' : 'Coming Soon'}
                            <ArrowRight className="h-4 w-4 ml-2" />
                          </Button>
                        </Link>
                      </CardContent>
                    </Card>
                    {/* Connector Arrow */}
                    {index < workflowSteps.length - 1 && (
                      <div className="hidden md:block absolute top-1/2 -right-3 transform -translate-y-1/2 z-10">
                        <ArrowRight className="h-6 w-6 text-slate-400" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
              
              {/* Overall Progress */}
              <div className="mt-8 p-4 bg-slate-50 rounded-lg">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-slate-700">Workflow Progress</span>
                  <span className="text-sm text-slate-500">0 of 3 steps completed</span>
                </div>
                <Progress value={0} className="w-full" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
          <Card className="border-0 bg-white/60 backdrop-blur-sm hover:bg-white/80 transition-all duration-200">
            <CardHeader>
              <CardTitle className="flex items-center text-lg">
                <Upload className="h-5 w-5 mr-2 text-blue-600" />
                Quick Upload
              </CardTitle>
              <CardDescription>
                Upload your compound or protein data files
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <Link to="/services/ligand-preparation">
                  <Button variant="outline" className="w-full justify-start">
                    <Atom className="h-4 w-4 mr-2" />
                    Upload Ligands (CSV/Excel)
                  </Button>
                </Link>
                <Link to="/services/protein-preparation">
                  <Button variant="outline" className="w-full justify-start">
                    <Dna className="h-4 w-4 mr-2" />
                    Upload Proteins (PDB IDs)
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 bg-white/60 backdrop-blur-sm hover:bg-white/80 transition-all duration-200">
            <CardHeader>
              <CardTitle className="flex items-center text-lg">
                <Search className="h-5 w-5 mr-2 text-purple-600" />
                Recent Jobs
              </CardTitle>
              <CardDescription>
                View your recent docking calculations
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-center py-4">
                <div className="w-16 h-16 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-3">
                  <Search className="h-8 w-8 text-purple-600" />
                </div>
                <p className="text-sm text-slate-600 mb-3">No recent jobs found</p>
                <Button variant="outline" size="sm">
                  View All Jobs
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 bg-white/60 backdrop-blur-sm hover:bg-white/80 transition-all duration-200">
            <CardHeader>
              <CardTitle className="flex items-center text-lg">
                <FileText className="h-5 w-5 mr-2 text-green-600" />
                Documentation
              </CardTitle>
              <CardDescription>
                Guides and tutorials for molecular docking
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <Button variant="ghost" className="w-full justify-start text-sm">
                  Getting Started Guide
                </Button>
                <Button variant="ghost" className="w-full justify-start text-sm">
                  Data Format Guidelines
                </Button>
                <Button variant="ghost" className="w-full justify-start text-sm">
                  API Documentation
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Main Modules */}
        <Tabs defaultValue="ligand" className="space-y-6">
          <TabsList className="grid w-full grid-cols-3 bg-white/60 backdrop-blur-sm">
            <TabsTrigger value="ligand" className="data-[state=active]:bg-teal-600 data-[state=active]:text-white">
              <Atom className="h-4 w-4 mr-2" />
              Ligand Module
            </TabsTrigger>
            <TabsTrigger value="protein" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white">
              <Dna className="h-4 w-4 mr-2" />
              Protein Module
            </TabsTrigger>
            <TabsTrigger value="results" className="data-[state=active]:bg-purple-600 data-[state=active]:text-white">
              <Search className="h-4 w-4 mr-2" />
              Results & Analysis
            </TabsTrigger>
          </TabsList>

          <TabsContent value="ligand" className="space-y-6">
            <LigandModule />
          </TabsContent>

          <TabsContent value="protein" className="space-y-6">
            <ProteinModule />
          </TabsContent>

          <TabsContent value="results" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Search className="h-5 w-5 mr-2 text-purple-600" />
                  Results & Analysis
                </CardTitle>
                <CardDescription>
                  View docking results, binding poses, and interaction analysis
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-center py-12">
                  <div className="w-24 h-24 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Search className="h-12 w-12 text-purple-600" />
                  </div>
                  <h3 className="text-lg font-semibold text-slate-700 mb-2">No Results Yet</h3>
                  <p className="text-slate-500 mb-4">
                    Complete ligand and protein preparation to start docking analysis
                  </p>
                  <Button variant="outline" disabled>
                    Coming in Phase 2
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default Home;
