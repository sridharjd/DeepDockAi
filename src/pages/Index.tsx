
import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { FileText, Search, Upload, Atom, Dna } from 'lucide-react';
import LigandModule from '@/components/LigandModule';
import ProteinModule from '@/components/ProteinModule';
import DashboardStats from '@/components/DashboardStats';

const Index = () => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-teal-50">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md border-b border-slate-200/60 sticky top-0 z-50">
        <div className="container mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="bg-gradient-to-br from-blue-600 to-teal-600 p-3 rounded-xl">
                <Atom className="h-8 w-8 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-teal-600 bg-clip-text text-transparent">
                  MolDock Pro
                </h1>
                <p className="text-sm text-slate-600">In Silico Molecular Docking Service</p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <Badge variant="secondary" className="bg-green-100 text-green-700 hover:bg-green-200">
                v1.0 Beta
              </Badge>
              <Button variant="outline" size="sm">
                Documentation
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-6 py-8">
        {/* Dashboard Stats */}
        <DashboardStats />

        {/* Welcome Section */}
        <div className="mb-8">
          <Card className="border-0 bg-gradient-to-r from-blue-600 to-teal-600 text-white">
            <CardContent className="p-8">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-3xl font-bold mb-2">Welcome to MolDock Pro</h2>
                  <p className="text-blue-100 mb-4 max-w-2xl">
                    Streamline your molecular docking workflows with automated ligand and protein preparation. 
                    Integrate with PubChem and RCSB PDB for comprehensive virtual screening.
                  </p>
                  <div className="flex space-x-4">
                    <Button variant="secondary" className="bg-white text-blue-600 hover:bg-blue-50">
                      <Upload className="h-4 w-4 mr-2" />
                      Quick Start
                    </Button>
                    <Button variant="outline" className="border-white text-white hover:bg-white/10">
                      View Tutorial
                    </Button>
                  </div>
                </div>
                <div className="hidden lg:block">
                  <div className="relative">
                    <div className="w-32 h-32 bg-white/20 rounded-full flex items-center justify-center">
                      <Dna className="h-16 w-16 text-white" />
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Main Modules */}
        <Tabs defaultValue="ligand" className="space-y-6">
          <TabsList className="grid w-full grid-cols-3 bg-white/60 backdrop-blur-sm">
            <TabsTrigger value="ligand" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white">
              <Atom className="h-4 w-4 mr-2" />
              Ligand Module
            </TabsTrigger>
            <TabsTrigger value="protein" className="data-[state=active]:bg-teal-600 data-[state=active]:text-white">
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

export default Index;
