
import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dna, Database, CheckCircle, ArrowRight } from 'lucide-react';
import ProteinModule from '@/components/ProteinModule';

const ProteinPreparation = () => {
  const features = [
    'Fetch structures from RCSB PDB',
    'Remove water molecules',
    'Add hydrogens automatically',
    'Assign partial charges',
    'Detect binding pockets',
    'Export to PDBQT format'
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-teal-50">
      <div className="container mx-auto px-6 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center space-x-3 mb-4">
            <div className="bg-gradient-to-br from-blue-600 to-teal-600 p-3 rounded-xl">
              <Dna className="h-8 w-8 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-teal-600 bg-clip-text text-transparent">
                Protein Preparation Service
              </h1>
              <p className="text-slate-600">Automated protein structure preparation for molecular docking</p>
            </div>
          </div>
          
          <div className="flex items-center space-x-2 mb-6">
            <Badge variant="secondary" className="bg-blue-100 text-blue-700">
              <Database className="h-3 w-3 mr-1" />
              RCSB PDB Integration
            </Badge>
            <Badge variant="secondary" className="bg-green-100 text-green-700">
              <CheckCircle className="h-3 w-3 mr-1" />
              Automated Processing
            </Badge>
          </div>
        </div>

        {/* Features Overview */}
        <Card className="mb-8 border-0 bg-white/60 backdrop-blur-sm">
          <CardHeader>
            <CardTitle>Service Features</CardTitle>
            <CardDescription>
              Comprehensive protein preparation pipeline for molecular docking studies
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

        {/* Main Module */}
        <ProteinModule />
      </div>
    </div>
  );
};

export default ProteinPreparation;
