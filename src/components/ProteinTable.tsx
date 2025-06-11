import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Eye, Download, Dna } from 'lucide-react';

const ProteinTable = () => {
  const sampleData = [
    {
      pdbId: '1HSG',
      name: 'HIV-1 Protease',
      resolution: '2.0 Å',
      bindingSites: '2',
      chains: 'A, B',
      status: 'Processed',
      structure_source: 'alphafold',
    },
    {
      pdbId: '1HTM',
      name: 'HIV-1 Protease Complex',
      resolution: '1.8 Å',
      bindingSites: '1',
      chains: 'A, B',
      status: 'Processing',
      structure_source: 'rcsb',
    },
    {
      pdbId: '3CL7',
      name: 'SARS-CoV Main Protease',
      resolution: '2.1 Å',
      bindingSites: '3',
      chains: 'A',
      status: 'Processed',
      structure_source: 'unknown',
    },
  ];

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Processed':
        return 'bg-green-100 text-green-700 hover:bg-green-200';
      case 'Processing':
        return 'bg-yellow-100 text-yellow-700 hover:bg-yellow-200';
      case 'Failed':
        return 'bg-red-100 text-red-700 hover:bg-red-200';
      default:
        return 'bg-slate-100 text-slate-700 hover:bg-slate-200';
    }
  };

  return (
    <Card className="border-0 bg-white/60 backdrop-blur-sm">
      <CardHeader>
        <CardTitle className="flex items-center">
          <Dna className="h-5 w-5 mr-2 text-teal-600" />
          Processed Proteins
        </CardTitle>
        <CardDescription>
          View and manage your prepared protein structures
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="text-left py-3 px-2 font-medium text-slate-600">Protein</th>
                <th className="text-left py-3 px-2 font-medium text-slate-600">Resolution</th>
                <th className="text-left py-3 px-2 font-medium text-slate-600">Chains</th>
                <th className="text-left py-3 px-2 font-medium text-slate-600">Binding Sites</th>
                <th className="text-left py-3 px-2 font-medium text-slate-600">Source</th>
                <th className="text-left py-3 px-2 font-medium text-slate-600">Status</th>
                <th className="text-left py-3 px-2 font-medium text-slate-600">Actions</th>
              </tr>
            </thead>
            <tbody>
              {sampleData.map((protein, index) => (
                <tr key={index} className="border-b border-slate-100 hover:bg-teal-50/50">
                  <td className="py-3 px-2">
                    <div>
                      <p className="font-medium text-slate-800">{protein.name}</p>
                      <p className="text-sm text-slate-500">PDB: {protein.pdbId}</p>
                    </div>
                  </td>
                  <td className="py-3 px-2 text-slate-700">{protein.resolution}</td>
                  <td className="py-3 px-2 text-slate-700">{protein.chains}</td>
                  <td className="py-3 px-2 text-slate-700">{protein.bindingSites}</td>
                  <td className="py-3 px-2 text-slate-700">
                    <Badge>
                      {protein.structure_source === 'alphafold' ? 'AlphaFold' : protein.structure_source === 'rcsb' ? 'RCSB' : 'Unknown'}
                    </Badge>
                  </td>
                  <td className="py-3 px-2">
                    <Badge className={getStatusColor(protein.status)}>
                      {protein.status}
                    </Badge>
                  </td>
                  <td className="py-3 px-2">
                    <div className="flex space-x-1">
                      <Button size="sm" variant="ghost" className="h-8 w-8 p-0">
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button size="sm" variant="ghost" className="h-8 w-8 p-0">
                        <Download className="h-4 w-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        
        {sampleData.length === 0 && (
          <div className="text-center py-8">
            <Dna className="h-12 w-12 text-slate-300 mx-auto mb-4" />
            <p className="text-slate-500">No proteins processed yet</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default ProteinTable;
