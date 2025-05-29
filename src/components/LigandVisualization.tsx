import React, { useEffect, useRef, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, RotateCcw, ZoomIn, ZoomOut, AlertCircle, Atom } from 'lucide-react';
import * as THREE from 'three';
import * as $3Dmol from '3dmol';

interface LigandVisualizationProps {
  ligandId?: string;
  smilesString?: string;
  molecularFormula?: string;
  structureFilePath?: string;
  className?: string;
}

const LigandVisualization: React.FC<LigandVisualizationProps> = ({
  ligandId,
  smilesString,
  molecularFormula,
  structureFilePath,
  className = ''
}) => {
  const viewerRef = useRef<HTMLDivElement>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewer, setViewer] = useState<any>(null);

  useEffect(() => {
    if (viewerRef.current) {
      initializeViewer();
    }
    return () => {
      if (viewer) {
        viewer.clear();
      }
    };
  }, [smilesString, structureFilePath]);

  const initializeViewer = async () => {
    if (!viewerRef.current) return;

    setIsLoading(true);
    setError(null);

    try {
      const viewerInstance = $3Dmol.createViewer(viewerRef.current, {
        backgroundColor: 'white',
      });

      let moleculeData: string;
      if (structureFilePath) {
        // Fetch structure file (SDF, MOL2, etc.)
        const response = await fetch(`/api/ligands/files/${structureFilePath}`);
        moleculeData = await response.text();
      } else if (smilesString) {
        // Convert SMILES to 3D structure using an external API or RDKit
        const response = await fetch('https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/3D/conformers/SDF', {
          method: 'POST',
          body: smilesString,
        });
        moleculeData = await response.text();
      } else {
        throw new Error('No valid molecule data provided');
      }

      viewerInstance.addModel(moleculeData, structureFilePath?.split('.').pop() || 'sdf');
      viewerInstance.setStyle({}, { stick: { radius: 0.2, color: 'spectrum' } });
      viewerInstance.zoomTo();
      viewerInstance.render();

      setViewer(viewerInstance);
    } catch (err) {
      setError('Failed to load 3D visualization');
      console.error('Ligand visualization error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDownload = async () => {
    if (structureFilePath) {
      window.location.href = `/api/ligands/files/${structureFilePath}`;
    } else if (smilesString) {
      const blob = new Blob([smilesString], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `ligand_${ligandId || 'molecule'}.smi`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  };

  const handleReset = () => {
    if (viewer) {
      viewer.clear();
      initializeViewer();
    }
  };

  const handleZoomIn = () => {
    if (viewer) {
      viewer.zoom(1.2);
      viewer.render();
    }
  };

  const handleZoomOut = () => {
    if (viewer) {
      viewer.zoom(0.8);
      viewer.render();
    }
  };

  if (!smilesString) {
    return (
      <Card className={`border-0 bg-white/60 backdrop-blur-sm ${className}`}>
        <CardHeader>
          <CardTitle className="flex items-center text-lg">
            <Atom className="h-5 w-5 mr-2 text-purple-600" />
            3D Ligand Visualization
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center h-64 bg-gray-50 rounded-lg border-2 border-dashed border-gray-200">
            <div className="text-center text-gray-500">
              <Atom className="h-12 w-12 mx-auto mb-3 text-gray-300" />
              <p>No molecule data available</p>
              <p className="text-sm">Upload or select a ligand to view</p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={`border-0 bg-white/60 backdrop-blur-sm ${className}`}>
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-lg">
          <div className="flex items-center">
            <Atom className="h-5 w-5 mr-2 text-purple-600" />
            3D Ligand Visualization
          </div>
          <div className="flex space-x-1">
            <Button size="sm" variant="ghost" onClick={handleZoomIn}>
              <ZoomIn className="h-4 w-4" />
            </Button>
            <Button size="sm" variant="ghost" onClick={handleZoomOut}>
              <ZoomOut className="h-4 w-4" />
            </Button>
            <Button size="sm" variant="ghost" onClick={handleReset}>
              <RotateCcw className="h-4 w-4" />
            </Button>
            <Button size="sm" variant="ghost" onClick={handleDownload}>
              <Download className="h-4 w-4" />
            </Button>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <div className="text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600 mx-auto mb-3"></div>
              <p className="text-gray-500">Loading 3D visualization...</p>
            </div>
          </div>
        ) : error ? (
          <div className="flex items-center justify-center h-64 bg-red-50 rounded-lg border border-red-200">
            <div className="text-center text-red-600">
              <AlertCircle className="h-8 w-8 mx-auto mb-3" />
              <p>{error}</p>
              <Button size="sm" variant="outline" onClick={initializeViewer} className="mt-2">
                Retry
              </Button>
            </div>
          </div>
        ) : (
          <div 
            ref={viewerRef}
            className="h-64 w-full rounded-lg border border-gray-200 bg-white"
            style={{ minHeight: '256px' }}
          />
        )}
      </CardContent>
    </Card>
  );
};

export default LigandVisualization;
