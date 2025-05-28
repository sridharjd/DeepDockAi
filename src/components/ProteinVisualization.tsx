
import React, { useState, useEffect, useRef } from 'react';
import { io as socketIO } from 'socket.io-client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Download, RotateCcw, ZoomIn, ZoomOut, Maximize, Eye, EyeOff } from 'lucide-react';

interface ProteinVisualizationProps {
  proteinId?: string;
  pdbData?: string;
  showControls?: boolean;
  height?: string;
}

const ProteinVisualization: React.FC<ProteinVisualizationProps> = ({ 
  proteinId, 
  pdbData, 
  showControls = true,
  height = "400px"
}) => {
  const viewerRef = useRef<HTMLDivElement>(null);
  const [viewer, setViewer] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [representations, setRepresentations] = useState({
    cartoon: true,
    surface: false,
    sticks: false,
    spheres: false
  });

  // Initialize 3DMol viewer
  useEffect(() => {
    if (viewerRef.current && typeof window !== 'undefined') {
      try {
        // @ts-ignore
        const $3Dmol = window.$3Dmol;
        if ($3Dmol) {
          const config = { backgroundColor: 'white' };
          const newViewer = $3Dmol.createViewer(viewerRef.current, config);
          setViewer(newViewer);
        }
      } catch (err) {
        console.error('Error initializing 3DMol viewer:', err);
        setError('Failed to initialize 3D viewer');
      }
    }
  }, []);

  // Load protein data
  useEffect(() => {
    if (viewer && pdbData) {
      loadProteinData(pdbData);
    }
  }, [viewer, pdbData]);

  const loadProteinData = (data: string) => {
    if (!viewer) return;
    
    setIsLoading(true);
    setError(null);
    
    try {
      viewer.clear();
      viewer.addModel(data, 'pdb');
      updateRepresentations();
      viewer.zoomTo();
      viewer.render();
      setIsLoading(false);
    } catch (err) {
      console.error('Error loading protein data:', err);
      setError('Failed to load protein structure');
      setIsLoading(false);
    }
  };

  const updateRepresentations = () => {
    if (!viewer) return;
    
    viewer.removeAllShapes();
    
    if (representations.cartoon) {
      viewer.setStyle({}, {cartoon: {color: 'spectrum'}});
    }
    if (representations.surface) {
      viewer.addSurface('VDW', {opacity: 0.7, color: 'white'});
    }
    if (representations.sticks) {
      viewer.setStyle({}, {stick: {radius: 0.2}});
    }
    if (representations.spheres) {
      viewer.setStyle({}, {sphere: {radius: 0.5}});
    }
    
    viewer.render();
  };

  const downloadImage = () => {
    if (viewer) {
      const dataURL = viewer.pngURI();
      const link = document.createElement('a');
      link.download = 'protein-structure.png';
      link.href = dataURL;
      link.click();
    }
  };

  if (error) {
    return (
      <Card>
        <CardContent className="p-6 text-center">
          <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
          <p className="text-red-600">{error}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            3D Protein Structure
            {showControls && (
              <div className="flex space-x-2">
                <Button size="sm" variant="outline" onClick={() => viewer?.zoomTo()}>
                  <Maximize className="h-4 w-4" />
                </Button>
                <Button size="sm" variant="outline" onClick={downloadImage}>
                  <Download className="h-4 w-4" />
                </Button>
              </div>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div 
            ref={viewerRef} 
            style={{ height, width: '100%', position: 'relative' }}
            className="border rounded-lg bg-gray-50"
          >
            {isLoading && (
              <div className="absolute inset-0 flex items-center justify-center bg-white/80">
                <div className="text-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-2"></div>
                  <p>Loading structure...</p>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {showControls && (
        <Card>
          <CardHeader>
            <CardTitle>Visualization Controls</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {Object.entries(representations).map(([key, value]) => (
                <div key={key} className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id={key}
                    checked={value}
                    onChange={(e) => {
                      const newReps = { ...representations, [key]: e.target.checked };
                      setRepresentations(newReps);
                      updateRepresentations();
                    }}
                    className="rounded"
                  />
                  <label htmlFor={key} className="text-sm capitalize">
                    {key}
                  </label>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default ProteinVisualization;
