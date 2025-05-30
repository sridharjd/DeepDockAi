import React, { useEffect, useRef, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, RotateCcw, ZoomIn, ZoomOut, AlertCircle, Atom, Maximize } from 'lucide-react';

interface LigandVisualizationProps {
  ligandId?: string;
  smilesString?: string;
  molecularFormula?: string;
  structureFilePath?: string;
  className?: string;
  name?: string;
}

const LigandVisualization: React.FC<LigandVisualizationProps> = ({
  ligandId,
  smilesString,
  molecularFormula,
  structureFilePath,
  className = '',
  name
}) => {
  const viewerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (smilesString && viewerRef.current) {
      initializeVisualization();
    }
  }, [smilesString]);

  const initializeVisualization = async () => {
    if (!viewerRef.current || !smilesString) return;

    setIsLoading(true);
    setError(null);

    try {
      // Create a simple 2D/3D molecular visualization
      await render3DMolecule(smilesString);
    } catch (err) {
      setError('Failed to load 3D visualization');
      console.error('Ligand visualization error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const render3DMolecule = async (smiles: string) => {
    if (!viewerRef.current) return;

    // Clear previous content
    viewerRef.current.innerHTML = '';

    try {
      // Try to use 3Dmol.js if available
      if (typeof window !== 'undefined' && (window as any).$3Dmol) {
        const viewer = (window as any).$3Dmol.createViewer(viewerRef.current, {
          backgroundColor: 'white',
        });

        // Try to get 3D structure from PubChem or generate from SMILES
        try {
          const response = await fetch(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/${encodeURIComponent(smiles)}/SDF`, {
            method: 'GET',
            headers: {
              'Accept': 'chemical/x-mdl-sdfile'
            }
          });

          if (response.ok) {
            const sdfData = await response.text();
            viewer.addModel(sdfData, 'sdf');
            viewer.setStyle({}, { stick: { radius: 0.2, colorscheme: 'Jmol' } });
            viewer.addStyle({}, { sphere: { radius: 0.3, colorscheme: 'Jmol' } });
            viewer.zoomTo();
            viewer.render();
          } else {
            throw new Error('PubChem 3D structure not available');
          }
        } catch (e) {
          // Fallback: create a simple representation
          createFallbackVisualization(smiles);
        }
      } else {
        // Load 3Dmol.js dynamically if not available
        await load3DmolScript();
        await render3DMolecule(smiles);
      }
    } catch (error) {
      createFallbackVisualization(smiles);
    }
  };

  const load3DmolScript = (): Promise<void> => {
    return new Promise((resolve, reject) => {
      if ((window as any).$3Dmol) {
        resolve();
        return;
      }

      const script = document.createElement('script');
      script.src = 'https://3Dmol.csb.pitt.edu/build/3Dmol-min.js';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Failed to load 3Dmol.js'));
      document.head.appendChild(script);
    });
  };

  const createFallbackVisualization = (smiles: string) => {
    if (!viewerRef.current) return;

    // Create a simple molecular formula display as fallback
    const container = document.createElement('div');
    container.className = 'flex items-center justify-center h-full bg-gradient-to-br from-blue-50 to-purple-50 rounded-lg border-2 border-dashed border-gray-300';
    
    const content = document.createElement('div');
    content.className = 'text-center p-6';
    content.innerHTML = `
      <div class="mb-4">
        <svg class="h-16 w-16 mx-auto text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 8.172V5L8 4z"></path>
        </svg>
      </div>
      <h3 class="text-lg font-semibold text-gray-800 mb-2">Molecular Structure</h3>
      <p class="text-sm text-gray-600 mb-3">SMILES: ${smiles}</p>
      ${molecularFormula ? `<p class="text-sm text-gray-600 mb-3">Formula: ${molecularFormula}</p>` : ''}
      <p class="text-xs text-gray-500">3D visualization will be available with structure file</p>
    `;
    
    container.appendChild(content);
    viewerRef.current.appendChild(container);
  };

  const handleDownload = async () => {
    if (structureFilePath) {
      try {
        const response = await fetch(`/api/ligands/files/${structureFilePath}`);
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = structureFilePath;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      } catch (error) {
        console.error('Download failed:', error);
      }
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
    if (smilesString) {
      initializeVisualization();
    }
  };

  const handleFullscreen = () => {
    setIsFullscreen(!isFullscreen);
  };

  if (!smilesString && !structureFilePath) {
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
    <div className={isFullscreen ? 'fixed inset-0 z-50 bg-white' : ''}>
      <Card className={`border-0 bg-white/60 backdrop-blur-sm ${className} ${isFullscreen ? 'h-full' : ''}`}>
        <CardHeader>
          <CardTitle className="flex items-center justify-between text-lg">
            <div className="flex items-center">
              <Atom className="h-5 w-5 mr-2 text-purple-600" />
              3D Ligand Visualization
            </div>
            <div className="flex space-x-1">
              <Button size="sm" variant="ghost" onClick={handleReset}>
                <RotateCcw className="h-4 w-4" />
              </Button>
              <Button size="sm" variant="ghost" onClick={handleFullscreen}>
                <Maximize className="h-4 w-4" />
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
                <Button size="sm" variant="outline" onClick={handleReset} className="mt-2">
                  Retry
                </Button>
              </div>
            </div>
          ) : (
            <div 
              ref={viewerRef}
              className={`w-full rounded-lg border border-gray-200 bg-white ${isFullscreen ? 'h-[calc(100vh-120px)]' : 'h-64'}`}
              style={{ minHeight: isFullscreen ? 'calc(100vh - 120px)' : '256px' }}
            />
          )}
          
          {/* Molecule Info */}
          {smilesString && (
            <div className="mt-4 p-3 bg-gray-50 rounded-lg">
              <div className="text-sm">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <div>
                    <span className="font-medium">SMILES:</span>
                    <div className="font-mono text-xs break-all">{smilesString}</div>
                  </div>
                  {molecularFormula && (
                    <div>
                      <span className="font-medium">Formula:</span>
                      <div>{molecularFormula}</div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default LigandVisualization;
