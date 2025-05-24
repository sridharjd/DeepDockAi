
import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Upload, FileText, Atom, Search, Filter, Download } from 'lucide-react';
import FileUploader from '@/components/FileUploader';
import LigandTable from '@/components/LigandTable';
import MolecularFilters from '@/components/MolecularFilters';

const LigandModule = () => {
  const [activeStep, setActiveStep] = useState(1);
  const [uploadedData, setUploadedData] = useState(null);

  const steps = [
    { id: 1, title: 'Upload Data', icon: Upload, status: 'current' },
    { id: 2, title: 'Process Ligands', icon: Atom, status: 'upcoming' },
    { id: 3, title: 'Apply Filters', icon: Filter, status: 'upcoming' },
    { id: 4, title: 'Export Results', icon: Download, status: 'upcoming' },
  ];

  return (
    <div className="space-y-6">
      {/* Progress Steps */}
      <Card className="border-0 bg-white/60 backdrop-blur-sm">
        <CardContent className="p-6">
          <div className="flex items-center justify-between">
            {steps.map((step, index) => (
              <div key={step.id} className="flex items-center">
                <div className={`flex items-center justify-center w-10 h-10 rounded-full border-2 ${
                  step.status === 'current' 
                    ? 'bg-blue-600 border-blue-600 text-white' 
                    : step.status === 'completed'
                    ? 'bg-green-600 border-green-600 text-white'
                    : 'bg-slate-100 border-slate-300 text-slate-500'
                }`}>
                  <step.icon className="h-5 w-5" />
                </div>
                <div className="ml-3">
                  <p className={`text-sm font-medium ${
                    step.status === 'current' ? 'text-blue-600' : 'text-slate-500'
                  }`}>
                    {step.title}
                  </p>
                </div>
                {index < steps.length - 1 && (
                  <div className="flex-1 mx-4 h-0.5 bg-slate-200"></div>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center">
                <Atom className="h-5 w-5 mr-2 text-blue-600" />
                Ligand Preparation & Processing
              </CardTitle>
              <CardDescription>
                Upload compound data with CIDs or SMILES strings for automated processing
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="upload" className="space-y-4">
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="upload">Upload Data</TabsTrigger>
                  <TabsTrigger value="process">Process</TabsTrigger>
                  <TabsTrigger value="results">Results</TabsTrigger>
                </TabsList>

                <TabsContent value="upload" className="space-y-4">
                  <FileUploader 
                    acceptedTypes=".xlsx,.csv"
                    title="Upload Ligand Data"
                    description="Upload Excel or CSV files containing CIDs or SMILES strings"
                    onFileUpload={setUploadedData}
                  />
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
                    <div className="space-y-2">
                      <Label htmlFor="cid-input">Or Enter CID Directly</Label>
                      <Input 
                        id="cid-input" 
                        placeholder="e.g., 2244 (Aspirin)" 
                        className="bg-white/80"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="smiles-input">Or Enter SMILES</Label>
                      <Input 
                        id="smiles-input" 
                        placeholder="e.g., CC(=O)OC1=CC=CC=C1C(=O)O" 
                        className="bg-white/80"
                      />
                    </div>
                  </div>
                  
                  <Button className="w-full bg-blue-600 hover:bg-blue-700">
                    <Search className="h-4 w-4 mr-2" />
                    Fetch from PubChem
                  </Button>
                </TabsContent>

                <TabsContent value="process" className="space-y-4">
                  <div className="text-center py-8">
                    <Atom className="h-16 w-16 text-blue-300 mx-auto mb-4" />
                    <h3 className="text-lg font-semibold text-slate-700 mb-2">Ready to Process</h3>
                    <p className="text-slate-500 mb-4">Upload data first to begin ligand processing</p>
                    <Button variant="outline" disabled>
                      Start Processing
                    </Button>
                  </div>
                </TabsContent>

                <TabsContent value="results" className="space-y-4">
                  <LigandTable />
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          <MolecularFilters />
          
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="text-lg">Processing Options</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Output Format</Label>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="secondary" className="cursor-pointer hover:bg-blue-100">
                    SDF
                  </Badge>
                  <Badge variant="outline" className="cursor-pointer hover:bg-blue-50">
                    MOL2
                  </Badge>
                  <Badge variant="outline" className="cursor-pointer hover:bg-blue-50">
                    PDBQT
                  </Badge>
                </div>
              </div>
              
              <div className="space-y-2">
                <Label>Conformer Generation</Label>
                <div className="flex items-center space-x-2">
                  <input type="checkbox" id="conformers" className="rounded" defaultChecked />
                  <label htmlFor="conformers" className="text-sm">Generate 3D conformers</label>
                </div>
              </div>
              
              <div className="space-y-2">
                <Label>Hydrogen Treatment</Label>
                <div className="flex items-center space-x-2">
                  <input type="checkbox" id="hydrogens" className="rounded" defaultChecked />
                  <label htmlFor="hydrogens" className="text-sm">Add hydrogens</label>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default LigandModule;
