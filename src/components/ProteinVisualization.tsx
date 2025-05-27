
import React, { useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Eye, Download, RotateCcw, ZoomIn, ZoomOut, Palette } from 'lucide-react';

interface ProteinVisualizationProps {
  selectedProtein: string | null;
}

const ProteinVisualization = ({ selectedProtein }: ProteinVisualizationProps) => {
  const viewerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedProtein && viewerRef.current) {
      // Initialize 3D visualization
      // In a real implementation, you would use a library like 3Dmol.js or NGL
      initializeViewer();
    }
  }, [selectedProtein]);

  const initializeViewer = () => {
    if (!viewerRef.current) return;

    // Clear previous content
    viewerRef.current.innerHTML = '';

    // Create a placeholder 3D viewer
    const placeholder = document.createElement('div');
    placeholder.style.cssText = `
      width: 100%;
      height: 400px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      color: white;
      font-size: 18px;
      text-align: center;
      position: relative;
    `;
    
    placeholder.innerHTML = `
      <div>
        <div style="font-size: 48px; margin-bottom: 16px;">🧬</div>
        <div>3D Protein Structure</div>
        <div style="font-size: 14px; margin-top: 8px; opacity: 0.8;">
          Interactive molecular viewer will be rendered here
        </div>
      </div>
    `;

    viewerRef.current.appendChild(placeholder);
  };

  if (!selectedProtein) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <Eye className="h-5 w-5 mr-2 text-purple-600" />
            3D Protein Visualization
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-16">
            <Eye className="h-16 w-16 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500 mb-2">No protein selected</p>
            <p className="text-sm text-gray-400">Select a protein to view its 3D structure</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <div className="flex items-center">
                <Eye className="h-5 w-5 mr-2 text-purple-600" />
                3D Structure Viewer
              </div>
              <div className="flex space-x-2">
                <Button size="sm" variant="outline">
                  <RotateCcw className="h-4 w-4" />
                </Button>
                <Button size="sm" variant="outline">
                  <ZoomIn className="h-4 w-4" />
                </Button>
                <Button size="sm" variant="outline">
                  <ZoomOut className="h-4 w-4" />
                </Button>
                <Button size="sm" variant="outline">
                  <Palette className="h-4 w-4" />
                </Button>
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div ref={viewerRef} className="w-full" />
            <div className="flex justify-between items-center mt-4">
              <div className="flex space-x-2">
                <Badge variant="secondary">Cartoon</Badge>
                <Badge variant="outline">Surface</Badge>
                <Badge variant="outline">Sticks</Badge>
              </div>
              <Button size="sm">
                <Download className="h-4 w-4 mr-2" />
                Export Image
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Structure Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label className="text-sm font-medium text-gray-500">PDB ID</Label>
              <p className="font-mono">1HSG</p>
            </div>
            <div>
              <Label className="text-sm font-medium text-gray-500">Resolution</Label>
              <p>2.0 Å</p>
            </div>
            <div>
              <Label className="text-sm font-medium text-gray-500">Method</Label>
              <p>X-ray Crystallography</p>
            </div>
            <div>
              <Label className="text-sm font-medium text-gray-500">Chains</Label>
              <p>A, B</p>
            </div>
            <div>
              <Label className="text-sm font-medium text-gray-500">Residues</Label>
              <p>198 (per chain)</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Binding Sites</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="border rounded-lg p-3">
              <div className="flex justify-between items-center mb-2">
                <span className="font-medium">Site 1</span>
                <Badge className="bg-green-100 text-green-800">Active</Badge>
              </div>
              <p className="text-sm text-gray-600">Volume: 450 Ų</p>
              <p className="text-sm text-gray-600">Druggability: 0.85</p>
            </div>
            <div className="border rounded-lg p-3">
              <div className="flex justify-between items-center mb-2">
                <span className="font-medium">Site 2</span>
                <Badge variant="outline">Allosteric</Badge>
              </div>
              <p className="text-sm text-gray-600">Volume: 280 Ų</p>
              <p className="text-sm text-gray-600">Druggability: 0.62</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Preparation Status</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex justify-between">
                <span>Water removal</span>
                <Badge className="bg-green-100 text-green-800">Complete</Badge>
              </div>
              <div className="flex justify-between">
                <span>Hydrogen addition</span>
                <Badge className="bg-green-100 text-green-800">Complete</Badge>
              </div>
              <div className="flex justify-between">
                <span>Charge assignment</span>
                <Badge className="bg-green-100 text-green-800">Complete</Badge>
              </div>
              <div className="flex justify-between">
                <span>Optimization</span>
                <Badge className="bg-blue-100 text-blue-800">In Progress</Badge>
              </div>
            </div>
            <Button className="w-full mt-4 bg-green-600 hover:bg-green-700">
              Ready for Docking
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default ProteinVisualization;
