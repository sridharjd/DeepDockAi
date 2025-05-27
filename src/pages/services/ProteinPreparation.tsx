
import React from 'react';
import ProteinPreparationWorkflow from '@/components/ProteinPreparationWorkflow';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dna } from 'lucide-react';

const ProteinPreparation = () => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-teal-50">
      <div className="container mx-auto px-6 py-8">
        <div className="max-w-7xl mx-auto">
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
              Fetch, filter, prepare, and visualize protein structures for molecular docking
            </p>
          </div>

          {/* Quick Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
            <Card className="bg-white/60 backdrop-blur-sm border-0">
              <CardContent className="p-4 text-center">
                <div className="text-2xl font-bold text-blue-600">1,200+</div>
                <div className="text-sm text-gray-600">Available Structures</div>
              </CardContent>
            </Card>
            <Card className="bg-white/60 backdrop-blur-sm border-0">
              <CardContent className="p-4 text-center">
                <div className="text-2xl font-bold text-green-600">95%</div>
                <div className="text-sm text-gray-600">Success Rate</div>
              </CardContent>
            </Card>
            <Card className="bg-white/60 backdrop-blur-sm border-0">
              <CardContent className="p-4 text-center">
                <div className="text-2xl font-bold text-purple-600">3D</div>
                <div className="text-sm text-gray-600">Visualization</div>
              </CardContent>
            </Card>
            <Card className="bg-white/60 backdrop-blur-sm border-0">
              <CardContent className="p-4 text-center">
                <div className="text-2xl font-bold text-orange-600">Auto</div>
                <div className="text-sm text-gray-600">Preparation</div>
              </CardContent>
            </Card>
          </div>

          {/* Main Workflow */}
          <ProteinPreparationWorkflow />
        </div>
      </div>
    </div>
  );
};

export default ProteinPreparation;
