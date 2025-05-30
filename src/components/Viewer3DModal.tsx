
import React, { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Download, RotateCcw, ZoomIn, ZoomOut, AlertCircle } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { apiClient } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';

interface Viewer3DModalProps {
  isOpen: boolean;
  onClose: () => void;
  structureData?: string;
  structureType: 'protein' | 'ligand';
  itemId: string;
  itemName: string;
  smilesString?: string;
}

const Viewer3DModal: React.FC<Viewer3DModalProps> = ({
  isOpen,
  onClose,
  structureData,
  structureType,
  itemId,
  itemName,
  smilesString
}) => {
  const viewerRef = useRef<HTMLDivElement>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outputFormat, setOutputFormat] = useState('pdb');
  const { toast } = useToast();

  useEffect(() => {
    if (isOpen && viewerRef.current) {
      initializeViewer();
    }
  }, [isOpen, structureData]);

  const initializeViewer = async () => {
    if (!viewerRef.current) return;

    setIsLoading(true);
    setError(null);

    try {
      // Create a placeholder 3D visualization
      if (structureType === 'protein' && structureData) {
        renderProteinVisualization();
      } else if (structureType === 'ligand' && (structureData || smilesString)) {
        renderLigandVisualization();
      }
    } catch (err) {
      setError('Failed to load 3D visualization');
      console.error('3D visualization error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const renderProteinVisualization = () => {
    if (!viewerRef.current) return;

    viewerRef.current.innerHTML = `
      <div class="flex items-center justify-center h-full bg-gradient-to-br from-blue-50 to-purple-50 rounded-lg border-2 border-dashed border-blue-200">
        <div class="text-center p-6">
          <div class="w-16 h-16 mx-auto bg-blue-100 rounded-full flex items-center justify-center mb-3">
            <svg class="w-8 h-8 text-blue-600" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
            </svg>
          </div>
          <h3 class="text-lg font-semibold text-gray-700 mb-2">Protein Structure</h3>
          <p class="text-sm text-gray-500 mb-3">${itemName}</p>
          <div class="space-y-1 text-xs text-gray-400">
            <p>• 3D protein visualization</p>
            <p>• Secondary structure</p>
            <p>• Surface representation</p>
          </div>
        </div>
      </div>
    `;
  };

  const renderLigandVisualization = () => {
    if (!viewerRef.current) return;

    viewerRef.current.innerHTML = `
      <div class="flex items-center justify-center h-full bg-gradient-to-br from-purple-50 to-pink-50 rounded-lg border-2 border-dashed border-purple-200">
        <div class="text-center p-6">
          <div class="w-16 h-16 mx-auto bg-purple-100 rounded-full flex items-center justify-center mb-3">
            <svg class="w-8 h-8 text-purple-600" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="6" cy="6" r="2"/>
              <circle cx="18" cy="6" r="2"/>
              <circle cx="6" cy="18" r="2"/>
              <circle cx="18" cy="18" r="2"/>
              <circle cx="12" cy="12" r="3"/>
              <line x1="6" y1="8" x2="10" y2="10" stroke="currentColor" stroke-width="2"/>
              <line x1="14" y1="10" x2="18" y2="8" stroke="currentColor" stroke-width="2"/>
            </svg>
          </div>
          <h3 class="text-lg font-semibold text-gray-700 mb-2">Ligand Structure</h3>
          <p class="text-sm text-gray-500 mb-3">${itemName}</p>
          ${smilesString ? `<p class="text-xs text-gray-500 mb-3 font-mono">${smilesString}</p>` : ''}
          <div class="space-y-1 text-xs text-gray-400">
            <p>• 3D molecular visualization</p>
            <p>• Ball and stick model</p>
            <p>• Surface representation</p>
          </div>
        </div>
      </div>
    `;
  };

  const handleDownload = async () => {
    try {
      setIsLoading(true);
      
      if (structureType === 'protein') {
        const response = await apiClient.convertProteinFormat(itemId, outputFormat);
        downloadFile(response, `${itemName}.${outputFormat}`);
      } else {
        const response = await apiClient.convertLigandFormat(itemId, outputFormat);
        downloadFile(response, `${itemName}.${outputFormat}`);
      }
      
      toast({
        title: "Success",
        description: `Downloaded ${itemName} in ${outputFormat.toUpperCase()} format`,
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Download Error",
        description: "Failed to download structure file",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const downloadFile = (data: Blob | string, filename: string) => {
    const blob = data instanceof Blob ? data : new Blob([data], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const availableFormats = structureType === 'protein' 
    ? ['pdb', 'mol2', 'sdf', 'xyz', 'cif']
    : ['mol2', 'sdf', 'xyz', 'smi', 'mol'];

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl h-[80vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between">
            <span>3D Structure Viewer - {itemName}</span>
            <div className="flex items-center space-x-2">
              <Select value={outputFormat} onValueChange={setOutputFormat}>
                <SelectTrigger className="w-24">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {availableFormats.map((format) => (
                    <SelectItem key={format} value={format}>
                      {format.toUpperCase()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button size="sm" variant="outline" onClick={handleDownload} disabled={isLoading}>
                <Download className="h-4 w-4" />
              </Button>
              <Button size="sm" variant="outline" onClick={initializeViewer}>
                <RotateCcw className="h-4 w-4" />
              </Button>
            </div>
          </DialogTitle>
        </DialogHeader>
        
        <div className="flex-1 min-h-0">
          {isLoading ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-3"></div>
                <p className="text-gray-500">Loading 3D visualization...</p>
              </div>
            </div>
          ) : error ? (
            <div className="flex items-center justify-center h-full bg-red-50 rounded-lg border border-red-200">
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
              className="h-full w-full rounded-lg border border-gray-200 bg-white"
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default Viewer3DModal;
