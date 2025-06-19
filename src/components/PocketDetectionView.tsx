import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Pocket, Eye } from 'lucide-react';
import { Protein } from '@/hooks/useProteins';
import Viewer3DModal from './Viewer3DModal';

interface PocketDetectionViewProps {
  protein: Protein;
  onViewPocket: (pocket: any) => void;
  selectedPocketIds?: string[];
  onSelectPocket?: (pocketId: string) => void;
  onSelectAll?: (checked: boolean) => void;
  pocketSelectionEnabled?: boolean;
}

const PocketDetectionView: React.FC<PocketDetectionViewProps> = ({ protein, onViewPocket, selectedPocketIds = [], onSelectPocket, onSelectAll, pocketSelectionEnabled = true }) => {
  const [selectedPocket, setSelectedPocket] = useState<any | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  if (!protein.pockets || protein.pockets.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Pocket className="h-5 w-5 text-blue-600" />
            <span>Pocket Detection</span>
          </CardTitle>
          <CardDescription>
            No pockets detected for this protein
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const allSelected = protein.pockets.length > 0 && selectedPocketIds.length === protein.pockets.length;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Pocket className="h-5 w-5 text-blue-600" />
            <span>Pocket Detection</span>
          </CardTitle>
          <CardDescription>
            {protein.pockets.length} pocket(s) detected in {protein.name}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Rank</TableHead>
                <TableHead>Score</TableHead>
                <TableHead>Center</TableHead>
                <TableHead>Size</TableHead>
                <TableHead>Residues</TableHead>
                <TableHead>Surface Points</TableHead>
                <TableHead>Actions</TableHead>
                <TableHead>
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={e => onSelectAll && onSelectAll(e.target.checked)}
                    aria-label="Select all pockets"
                    disabled={!pocketSelectionEnabled}
                  />
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {protein.pockets.map((pocket) => (
                <TableRow key={pocket.id}>
                  <TableCell>
                    <Badge variant="outline" className="font-mono">
                      #{pocket.rank}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary" className="font-mono">
                      {pocket.score.toFixed(2)}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="font-mono text-sm">
                      X: {pocket.center.x.toFixed(2)}<br />
                      Y: {pocket.center.y.toFixed(2)}<br />
                      Z: {pocket.center.z.toFixed(2)}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="font-mono text-sm">
                      {pocket.size.x.toFixed(2)} Å
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="max-w-[200px] truncate" title={pocket.residues.join(', ')}>
                      {pocket.residues.length} residues
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {pocket.surface_points}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSelectedPocket(pocket);
                        setModalOpen(true);
                      }}
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                  </TableCell>
                  <TableCell>
                    <input
                      type="checkbox"
                      checked={selectedPocketIds.includes(pocket.id)}
                      onChange={() => onSelectPocket && onSelectPocket(pocket.id)}
                      aria-label={`Select pocket ${pocket.id}`}
                      disabled={!pocketSelectionEnabled}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <Viewer3DModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        data={protein}
        type="protein"
        pocket={selectedPocket}
      />
    </>
  );
};

export default PocketDetectionView; 