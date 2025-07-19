import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Pocket, Eye } from 'lucide-react';
import { Protein } from '@/hooks/useProteins';
import Viewer3DModal from './Viewer3DModal';
import { ScrollArea } from "./ui/scroll-area";

interface Pocket {
  id: string;
  rank: number;
  score: number;
  center: { x: number; y: number; z: number };
  size: { x: number };
  residues: string[];
  surface_points: number;
}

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

  // Default select only Rank 1 pocket on mount if enabled and none selected
  useEffect(() => {
    if (
      pocketSelectionEnabled &&
      protein.pockets &&
      protein.pockets.length > 0 &&
      selectedPocketIds.length === 0 &&
      onSelectPocket
    ) {
      const rank1Pocket = protein.pockets.find((p: any) => p.rank === 1);
      if (rank1Pocket) {
        onSelectPocket(rank1Pocket.id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pocketSelectionEnabled, protein.pockets, selectedPocketIds.length]);

  // Guard against null or undefined pockets array
  if (!protein.pockets || !Array.isArray(protein.pockets) || protein.pockets.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Detected Pockets</CardTitle>
        </CardHeader>
        <CardContent>
          <div>No pockets detected or data is still loading.</div>
        </CardContent>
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
          <ScrollArea className="h-[400px]">
            <div className="space-y-4">
              {pocketSelectionEnabled && protein.pockets && protein.pockets.length > 0 && (
                <div className="mb-2 text-xs text-red-600">
                  By default, only Rank 1 pocket is selected. Use Select All to select all pockets.
                </div>
              )}
              {pocketSelectionEnabled && protein.pockets && protein.pockets.length > 0 && (
                <div className="flex items-center mb-2">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={e => onSelectAll(e.target.checked)}
                  />
                  <span className="ml-2 text-sm">Select All Pockets</span>
                </div>
              )}
              {protein.pockets.map((pocket: any) => (
                <div key={pocket.id} className="p-4 border rounded-md flex items-center">
                  {pocketSelectionEnabled && (
                    <input
                      type="checkbox"
                      checked={selectedPocketIds.includes(pocket.id)}
                      onChange={() => onSelectPocket(pocket.id)}
                      className="mr-2"
                    />
                  )}
                  <div className="flex-1">
                    <div className="flex justify-between items-center">
                      <div className="text-sm font-medium">Rank: {pocket.rank}</div>
                      <span className="ml-2 text-xs bg-gray-200 px-2 py-1 rounded">Score: {pocket.score.toFixed(3)}</span>
                      <button className="ml-4 text-blue-600 underline text-xs" onClick={() => onViewPocket(pocket)}>
                        View
                      </button>
                    </div>
                    <div className="text-xs text-muted-foreground mt-2">
                      Center (x, y, z): {pocket.center?.x?.toFixed(2) || 'N/A'}, {pocket.center?.y?.toFixed(2) || 'N/A'}, {pocket.center?.z?.toFixed(2) || 'N/A'}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1 truncate">
                      Residues: {pocket.residues.join(', ')}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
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