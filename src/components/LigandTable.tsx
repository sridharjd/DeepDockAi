
import React, { useState, useMemo} from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Eye, Download, Atom, RefreshCw, Trash2 } from 'lucide-react';
import { useLigands, useProcessLigands, useDeleteLigand, Ligand } from '@/hooks/useLigands';
import { useToast } from '@/hooks/use-toast';
import LigandVisualization from '@/components/LigandVisualization';

const LigandTable = () => {
  const { data: ligands, isLoading } = useLigands();
  const processLigands = useProcessLigands();
  const deleteLigand = useDeleteLigand();
  const { toast } = useToast();
  const [sortField, setSortField] = useState<keyof Ligand>('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [selectedLigand, setSelectedLigand] = useState<Ligand | null>(null);

  const handleSort = (field: keyof Ligand) => {
    if (field === sortField) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const sortedLigands = useMemo(() => {
    if (!ligands) return [];
    let filtered = ligands;
    if (filterStatus !== 'all') {
      filtered = ligands.filter(ligand => ligand.preparation_status === filterStatus);
    }
    return filtered.sort((a, b) => {
      const aValue = a[sortField] ?? '';
      const bValue = b[sortField] ?? '';
      if (typeof aValue === 'number' && typeof bValue === 'number') {
        return sortOrder === 'asc' ? aValue - bValue : bValue - aValue;
      }
      return sortOrder === 'asc'
        ? String(aValue).localeCompare(String(bValue))
        : String(bValue).localeCompare(String(aValue));
    });
  }, [ligands, sortField, sortOrder, filterStatus]);

  const handleRetry = (ligandId: string) => {
    processLigands.mutate({
      ligand_ids: [ligandId],
      filters: {},
    });
  };

  const handleDelete = (ligandId: string, ligandName: string) => {
    if (window.confirm(`Are you sure you want to delete "${ligandName}"? This action cannot be undone.`)) {
      deleteLigand.mutate(ligandId);
    }
  };

  const handleView = (ligand: Ligand) => {
    setSelectedLigand(ligand);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-green-100 text-green-700 hover:bg-green-200';
      case 'processing':
        return 'bg-yellow-100 text-yellow-700 hover:bg-yellow-200';
      case 'failed':
        return 'bg-red-100 text-red-700 hover:bg-red-200';
      default:
        return 'bg-slate-100 text-slate-700 hover:bg-slate-200';
    }
  };

  if (isLoading) {
    return <div>Loading ligands...</div>;
  }

  return (
    <div className="space-y-6">
      <Card className="border-0 bg-white/60 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="flex items-center">
            <Atom className="h-5 w-5 mr-2 text-blue-600" />
            Processed Ligands
          </CardTitle>
          <CardDescription>
            View and manage your processed ligand compounds
          </CardDescription>
          <div className="flex space-x-2">
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="border rounded px-2 py-1"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="processing">Processing</option>
              <option value="completed">Completed</option>
              <option value="failed">Failed</option>
            </select>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-b border-slate-200">
                  <TableHead onClick={() => handleSort('name')} className="cursor-pointer">
                    Compound {sortField === 'name' && (sortOrder === 'asc' ? '↑' : '↓')}
                  </TableHead>
                  <TableHead onClick={() => handleSort('smiles_string')} className="cursor-pointer">
                    SMILES {sortField === 'smiles_string' && (sortOrder === 'asc' ? '↑' : '↓')}
                  </TableHead>
                  <TableHead onClick={() => handleSort('molecular_weight')} className="cursor-pointer">
                    MW {sortField === 'molecular_weight' && (sortOrder === 'asc' ? '↑' : '↓')}
                  </TableHead>
                  <TableHead onClick={() => handleSort('logp')} className="cursor-pointer">
                    LogP {sortField === 'logp' && (sortOrder === 'asc' ? '↑' : '↓')}
                  </TableHead>
                  <TableHead>HBD/HBA</TableHead>
                  <TableHead>TPSA</TableHead>
                  <TableHead onClick={() => handleSort('preparation_status')} className="cursor-pointer">
                    Status {sortField === 'preparation_status' && (sortOrder === 'asc' ? '↑' : '↓')}
                  </TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedLigands.map((compound) => (
                  <TableRow key={compound.id} className="border-b border-slate-100 hover:bg-blue-50/50">
                    <TableCell>
                      <div>
                        <p className="font-medium text-slate-800">{compound.name}</p>
                        <p className="text-sm text-slate-500">{compound.id}</p>
                        {compound.molecular_formula && (
                          <p className="text-xs text-slate-400">{compound.molecular_formula}</p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <code className="text-xs bg-slate-100 px-2 py-1 rounded max-w-32 block truncate">
                        {compound.smiles_string || '-'}
                      </code>
                    </TableCell>
                    <TableCell>{compound.molecular_weight?.toFixed(2) || '-'}</TableCell>
                    <TableCell>{compound.logp?.toFixed(2) || '-'}</TableCell>
                    <TableCell>{compound.hbd || '-'}/{compound.hba || '-'}</TableCell>
                    <TableCell>{compound.tpsa?.toFixed(1) || '-'}</TableCell>
                    <TableCell>
                      <Badge className={getStatusColor(compound.preparation_status)}>
                        {compound.preparation_status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex space-x-1">
                        <Button 
                          size="sm" 
                          variant="ghost" 
                          className="h-8 w-8 p-0"
                          onClick={() => handleView(compound)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {compound.structure_file_path && (
                          <Button size="sm" variant="ghost" className="h-8 w-8 p-0">
                            <a href={`/api/files/${compound.structure_file_path}`} download>
                              <Download className="h-4 w-4" />
                            </a>
                          </Button>
                        )}
                        {compound.preparation_status === 'failed' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 w-8 p-0"
                            onClick={() => handleRetry(compound.id)}
                          >
                            <RefreshCw className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
                          onClick={() => handleDelete(compound.id, compound.name)}
                          disabled={deleteLigand.isPending}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {sortedLigands.length === 0 && (
            <div className="text-center py-8">
              <Atom className="h-12 w-12 text-slate-300 mx-auto mb-4" />
              <p className="text-slate-500">No ligands found</p>
            </div>
          )}
        </CardContent>
      </Card>

      {selectedLigand && (
        <LigandVisualization
          ligandId={selectedLigand.id}
          smilesString={selectedLigand.smiles_string}
          molecularFormula={selectedLigand.molecular_formula}
        />
      )}
    </div>
  );
};

export default LigandTable;
