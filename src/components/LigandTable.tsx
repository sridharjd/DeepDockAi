import React, { useState, useMemo } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Loader2, AlertCircle, CheckCircle, Clock, XCircle } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { apiClient } from '@/lib/api';

interface Ligand {
  id: string;
  name: string;
  pubchem_id?: string;
  smiles_string?: string;
  preparation_status: 'pending' | 'processing' | 'completed' | 'failed';
  structure_file_path?: string;
  molecular_formula?: string;
  created_by: string;
}

interface LigandTableProps {
  ligands: Ligand[];
  isLoading: boolean;
  selectedLigandIds: string[];
  onSelectionChange: (selectedIds: string[]) => void;
}

const LigandTable: React.FC<LigandTableProps> = ({
  ligands,
  isLoading,
  selectedLigandIds,
  onSelectionChange,
}) => {
  const { toast } = useToast();
  const [sortField, setSortField] = useState<keyof Ligand>('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  // Handle sorting
  const handleSort = (field: keyof Ligand) => {
    if (field === sortField) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  // Sorted and paginated ligands
  const sortedAndPaginatedLigands = useMemo(() => {
    const sorted = [...ligands].sort((a, b) => {
      const aValue = a[sortField] || '';
      const bValue = b[sortField] || '';
      if (aValue < bValue) return sortOrder === 'asc' ? -1 : 1;
      if (aValue > bValue) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });
    const start = (page - 1) * pageSize;
    return sorted.slice(start, start + pageSize);
  }, [ligands, sortField, sortOrder, page]);

  // Handle row selection
  const handleSelectLigand = (ligandId: string) => {
    const newSelected = selectedLigandIds.includes(ligandId)
      ? selectedLigandIds.filter(id => id !== ligandId)
      : [...selectedLigandIds, ligandId];
    onSelectionChange(newSelected);
  };

  // Handle select all on current page
  const handleSelectAll = () => {
    const currentPageIds = sortedAndPaginatedLigands.map(ligand => ligand.id);
    const allSelected = currentPageIds.every(id => selectedLigandIds.includes(id));
    if (allSelected) {
      onSelectionChange(selectedLigandIds.filter(id => !currentPageIds.includes(id)));
    } else {
      onSelectionChange([...new Set([...selectedLigandIds, ...currentPageIds])]);
    }
  };

  // Handle ligand deletion
  const handleDeleteLigand = async (ligandId: string) => {
    try {
      await apiClient.deleteLigand(ligandId);
      toast({
        title: 'Success',
        description: 'Ligand deleted successfully',
      });
      onSelectionChange(selectedLigandIds.filter(id => id !== ligandId));
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Deletion Error',
        description: error.message,
      });
    }
  };

  // Status indicator component
  const StatusIndicator = ({ status }: { status: Ligand['preparation_status'] }) => {
    const statusConfig = {
      pending: { icon: Clock, color: 'text-yellow-500', label: 'Pending' },
      processing: { icon: Loader2, color: 'text-blue-500 animate-spin', label: 'Processing' },
      completed: { icon: CheckCircle, color: 'text-green-500', label: 'Completed' },
      failed: { icon: XCircle, color: 'text-red-500', label: 'Failed' },
    };
    const { icon: Icon, color, label } = statusConfig[status];
    return (
      <div className="flex items-center space-x-1">
        <Icon className={`h-4 w-4 ${color}`} />
        <span>{label}</span>
      </div>
    );
  };

  // Pagination controls
  const totalPages = Math.ceil(ligands.length / pageSize);
  const isFirstPage = page === 1;
  const isLastPage = page === totalPages;

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12">
                <Checkbox
                  checked={
                    sortedAndPaginatedLigands.length > 0 &&
                    sortedAndPaginatedLigands.every(ligand =>
                      selectedLigandIds.includes(ligand.id)
                    )
                  }
                  onCheckedChange={handleSelectAll}
                  aria-label="Select all ligands on this page"
                />
              </TableHead>
              <TableHead onClick={() => handleSort('name')} className="cursor-pointer">
                Name {sortField === 'name' && (sortOrder === 'asc' ? '↑' : '↓')}
              </TableHead>
              <TableHead onClick={() => handleSort('pubchem_id')} className="cursor-pointer">
                PubChem ID {sortField === 'pubchem_id' && (sortOrder === 'asc' ? '↑' : '↓')}
              </TableHead>
              <TableHead onClick={() => handleSort('smiles_string')} className="cursor-pointer">
                SMILES {sortField === 'smiles_string' && (sortOrder === 'asc' ? '↑' : '↓')}
              </TableHead>
              <TableHead onClick={() => handleSort('preparation_status')} className="cursor-pointer">
                Status {sortField === 'preparation_status' && (sortOrder === 'asc' ? '↑' : '↓')}
              </TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center">
                  <Loader2 className="h-6 w-6 animate-spin mx-auto" />
                </TableCell>
              </TableRow>
            ) : sortedAndPaginatedLigands.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center">
                  No ligands found
                </TableCell>
              </TableRow>
            ) : (
              sortedAndPaginatedLigands.map(ligand => (
                <TableRow key={ligand.id}>
                  <TableCell>
                    <Checkbox
                      checked={selectedLigandIds.includes(ligand.id)}
                      onCheckedChange={() => handleSelectLigand(ligand.id)}
                      aria-label={`Select ligand ${ligand.name}`}
                    />
                  </TableCell>
                  <TableCell>{ligand.name}</TableCell>
                  <TableCell>{ligand.pubchem_id || '-'}</TableCell>
                  <TableCell className="max-w-xs truncate">{ligand.smiles_string || '-'}</TableCell>
                  <TableCell>
                    <StatusIndicator status={ligand.preparation_status} />
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => handleDeleteLigand(ligand.id)}
                      aria-label={`Delete ligand ${ligand.name}`}
                    >
                      Delete
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination Controls */}
      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">
          Showing {Math.min((page - 1) * pageSize + 1, ligands.length)}-
          {Math.min(page * pageSize, ligands.length)} of {ligands.length} ligands
        </div>
        <div className="flex space-x-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage(p => p - 1)}
            disabled={isFirstPage}
            aria-label="Previous page"
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage(p => p + 1)}
            disabled={isLastPage}
            aria-label="Next page"
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
};

export default LigandTable;