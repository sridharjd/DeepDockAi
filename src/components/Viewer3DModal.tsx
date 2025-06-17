
import React, { useEffect, useRef } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Download, Eye } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Protein } from '@/hooks/useProteins';
import * as NGL from 'ngl';

export interface Viewer3DModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: Protein & { selectedPocket?: any } | any; // Allow any type for ligand data
  type: 'protein' | 'ligand';
}

const Viewer3DModal: React.FC<Viewer3DModalProps> = ({
  isOpen,
  onClose,
  data,
  type
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<any>(null);
  const componentRef = useRef<any>(null);

  useEffect(() => {
    if (isOpen && containerRef.current) {
      // Initialize NGL stage
      stageRef.current = new NGL.Stage(containerRef.current, {
        backgroundColor: 'white',
        quality: 'medium',
      });

      // Load structure based on type
      if (type === 'protein') {
        loadProteinStructure();
      } else if (type === 'ligand') {
        loadLigandStructure();
      }

      return () => {
        if (stageRef.current) {
          stageRef.current.dispose();
        }
      };
    }
  }, [isOpen, data, type]);

  const loadProteinStructure = async () => {
    if (!data || !stageRef.current) return;

    try {
      // Try to load prepared structure first, fallback to original sequence
      const structureData = data.prepared_sequence || data.sequence;
      
      if (!structureData) {
        showFallbackMessage('No protein structure data available');
        return;
      }

      const blob = new Blob([structureData], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      
      const component = await stageRef.current.loadFile(url, { 
        defaultRepresentation: true,
        ext: data.prepared_sequence ? 'pdb' : 'pdb' // Assume PDB format
      });
      
      componentRef.current = component;
      
      // Add cartoon representation
      component.addRepresentation('cartoon', {
        color: 'residueindex',
        opacity: 0.8,
      });

      // Add surface representation
      component.addRepresentation('surface', {
        opacity: 0.2,
        color: 'hydrophobicity',
      });

      // If a pocket is selected, highlight it
      if (data.selectedPocket) {
        const pocket = data.selectedPocket;
        
        // Create pocket surface
        component.addRepresentation('surface', {
          sele: pocket.residues.join(' or '),
          opacity: 0.7,
          color: 'red',
        });

        // Add pocket center as sphere
        const sphere = new NGL.Shape('pocket-center');
        sphere.addSphere(
          [pocket.center.x, pocket.center.y, pocket.center.z],
          [1, 0, 0],
          2
        );
        stageRef.current.addShape(sphere, {
          color: 'red',
          opacity: 0.8,
        });
      }

      // Center the view
      stageRef.current.autoView();
      
      // Clean up blob URL
      URL.revokeObjectURL(url);
      
    } catch (error) {
      console.error('Error loading protein structure:', error);
      showFallbackMessage('Failed to load protein structure');
    }
  };

  const loadLigandStructure = async () => {
    if (!data || !stageRef.current) return;

    try {
      // Try to load prepared structure first, then fallback to SMILES
      let structureData = null;
      let fileExtension = 'sdf';

      if (data.prepared_structure) {
        structureData = data.prepared_structure;
        // Determine file type based on content or format
        if (data.prepared_structure.includes('PDBQT')) {
          fileExtension = 'pdbqt';
        } else if (data.prepared_structure.includes('MOL2')) {
          fileExtension = 'mol2';
        } else {
          fileExtension = 'pdb';
        }
      } else if (data.smiles) {
        // Try to fetch 3D structure from PubChem using SMILES
        try {
          const response = await fetch(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/${encodeURIComponent(data.smiles)}/SDF`);
          if (response.ok) {
            structureData = await response.text();
            fileExtension = 'sdf';
          }
        } catch (pubchemError) {
          console.warn('PubChem lookup failed:', pubchemError);
        }
      }

      if (!structureData) {
        showLigandFallback();
        return;
      }

      const blob = new Blob([structureData], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      
      const component = await stageRef.current.loadFile(url, { 
        defaultRepresentation: true,
        ext: fileExtension
      });
      
      componentRef.current = component;
      
      // Add ball and stick representation for ligand
      component.addRepresentation('ball+stick', {
        color: 'element',
        opacity: 0.9,
        radius: 0.3
      });

      // Add licorice representation for bonds
      component.addRepresentation('licorice', {
        color: 'element',
        opacity: 0.8
      });

      // Center the view
      stageRef.current.autoView();
      
      // Clean up blob URL
      URL.revokeObjectURL(url);
      
    } catch (error) {
      console.error('Error loading ligand structure:', error);
      showLigandFallback();
    }
  };

  const showFallbackMessage = (message: string) => {
    if (!containerRef.current) return;
    
    containerRef.current.innerHTML = `
      <div class="flex items-center justify-center h-full bg-gradient-to-br from-blue-50 to-purple-50 rounded-lg border-2 border-dashed border-gray-300">
        <div class="text-center p-6">
          <div class="mb-4">
            <svg class="h-16 w-16 mx-auto text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
            </svg>
          </div>
          <h3 class="text-lg font-semibold text-gray-800 mb-2">${message}</h3>
          <p class="text-sm text-gray-600">Structure visualization unavailable</p>
        </div>
      </div>
    `;
  };

  const showLigandFallback = () => {
    if (!containerRef.current) return;
    
    const smiles = data.smiles || 'N/A';
    const formula = data.molecular_formula || 'N/A';
    
    containerRef.current.innerHTML = `
      <div class="flex items-center justify-center h-full bg-gradient-to-br from-purple-50 to-blue-50 rounded-lg border-2 border-dashed border-gray-300">
        <div class="text-center p-6">
          <div class="mb-4">
            <svg class="h-16 w-16 mx-auto text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 8.172V5L8 4z"></path>
            </svg>
          </div>
          <h3 class="text-lg font-semibold text-gray-800 mb-2">Molecular Structure</h3>
          <div class="text-sm text-gray-600 mb-3">
            <p><strong>SMILES:</strong> ${smiles}</p>
            ${formula !== 'N/A' ? `<p><strong>Formula:</strong> ${formula}</p>` : ''}
          </div>
          <p class="text-xs text-gray-500">3D visualization will be available with prepared structure</p>
        </div>
      </div>
    `;
  };

  const handleDownload = (format: string) => {
    console.log(`Downloading ${type} in ${format} format`);
    
    if (type === 'protein') {
      const structureData = data.prepared_sequence || data.sequence;
      if (structureData) {
        const blob = new Blob([structureData], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${data.name || 'protein'}.${format.toLowerCase()}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }
    } else if (type === 'ligand') {
      const structureData = data.prepared_structure || data.smiles;
      if (structureData) {
        const blob = new Blob([structureData], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${data.name || 'ligand'}.${format.toLowerCase()}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }
    }
  };

  const getTitle = () => {
    if (type === 'protein') {
      return `Protein Structure Viewer - ${data?.name || 'Unknown'}`;
    } else {
      return `Ligand Viewer - ${data?.name || 'Unknown'}`;
    }
  };

  const getDescription = () => {
    if (type === 'protein') {
      return data?.selectedPocket ? 
        `Viewing pocket #${data.selectedPocket.rank} with score ${data.selectedPocket.score.toFixed(2)}` :
        'Interactive 3D protein structure visualization';
    } else {
      return 'Interactive 3D molecular structure visualization';
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl h-[80vh]">
        <DialogHeader>
          <DialogTitle>{getTitle()}</DialogTitle>
          <DialogDescription>{getDescription()}</DialogDescription>
        </DialogHeader>
        <div className="flex-1 flex flex-col">
          <div className="flex justify-end mb-4 space-x-2">
            <Select defaultValue="pdb" onValueChange={handleDownload}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Download" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pdb">Download PDB</SelectItem>
                <SelectItem value="pdbqt">Download PDBQT</SelectItem>
                <SelectItem value="sdf">Download SDF</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div ref={containerRef} className="flex-1 w-full border border-gray-200 rounded-lg" />
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default Viewer3DModal;
