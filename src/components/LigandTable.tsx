
import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Eye, Download, Atom } from 'lucide-react';

const LigandTable = () => {
  const sampleData = [
    {
      id: 'CID_2244',
      name: 'Aspirin',
      smiles: 'CC(=O)OC1=CC=CC=C1C(=O)O',
      mw: '180.16',
      logp: '1.19',
      hbd: '1',
      hba: '4',
      status: 'Processed',
    },
    {
      id: 'CID_5090',
      name: 'Ibuprofen',
      smiles: 'CC(C)CC1=CC=C(C=C1)C(C)C(=O)O',
      mw: '206.28',
      logp: '3.97',
      hbd: '1',
      hba: '2',
      status: 'Processing',
    },
    {
      id: 'CID_1983',
      name: 'Acetaminophen',
      smiles: 'CC(=O)NC1=CC=C(C=C1)O',
      mw: '151.16',
      logp: '0.46',
      hbd: '2',
      hba: '2',
      status: 'Processed',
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
          <Atom className="h-5 w-5 mr-2 text-blue-600" />
          Processed Ligands
        </CardTitle>
        <CardDescription>
          View and manage your processed ligand compounds
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="text-left py-3 px-2 font-medium text-slate-600">Compound</th>
                <th className="text-left py-3 px-2 font-medium text-slate-600">SMILES</th>
                <th className="text-left py-3 px-2 font-medium text-slate-600">MW</th>
                <th className="text-left py-3 px-2 font-medium text-slate-600">LogP</th>
                <th className="text-left py-3 px-2 font-medium text-slate-600">HBD/HBA</th>
                <th className="text-left py-3 px-2 font-medium text-slate-600">Status</th>
                <th className="text-left py-3 px-2 font-medium text-slate-600">Actions</th>
              </tr>
            </thead>
            <tbody>
              {sampleData.map((compound, index) => (
                <tr key={index} className="border-b border-slate-100 hover:bg-blue-50/50">
                  <td className="py-3 px-2">
                    <div>
                      <p className="font-medium text-slate-800">{compound.name}</p>
                      <p className="text-sm text-slate-500">{compound.id}</p>
                    </div>
                  </td>
                  <td className="py-3 px-2">
                    <code className="text-xs bg-slate-100 px-2 py-1 rounded max-w-32 block truncate">
                      {compound.smiles}
                    </code>
                  </td>
                  <td className="py-3 px-2 text-slate-700">{compound.mw}</td>
                  <td className="py-3 px-2 text-slate-700">{compound.logp}</td>
                  <td className="py-3 px-2 text-slate-700">{compound.hbd}/{compound.hba}</td>
                  <td className="py-3 px-2">
                    <Badge className={getStatusColor(compound.status)}>
                      {compound.status}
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
            <Atom className="h-12 w-12 text-slate-300 mx-auto mb-4" />
            <p className="text-slate-500">No ligands processed yet</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default LigandTable;
