import React, { useEffect, useRef } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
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
      if (type === 'protein' && data.prepared_sequence) {
        const blob = new Blob([data.prepared_sequence], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        
        stageRef.current.loadFile(url, { defaultRepresentation: true })
          .then((component: any) => {
            componentRef.current = component;
            
            // Add default representation
            component.addRepresentation('cartoon', {
              color: 'residueindex',
              opacity: 0.8,
            });

            // Add surface representation
            component.addRepresentation('surface', {
              opacity: 0.3,
              color: 'white',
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
          });
      } else if (type === 'ligand' && data.prepared_structure) {
        // Load ligand structure
        const blob = new Blob([data.prepared_structure], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        
        stageRef.current.loadFile(url, { defaultRepresentation: true })
          .then((component: any) => {
            componentRef.current = component;
            
            // Add ball and stick representation for ligand
            component.addRepresentation('ball+stick', {
              color: 'element',
              opacity: 0.8,
            });

            // Center the view
            stageRef.current.autoView();
          });
      }

      return () => {
        if (stageRef.current) {
          stageRef.current.dispose();
        }
      };
    }
  }, [isOpen, data, type]);

  const handleDownload = (format: string) => {
    console.log(`Downloading ${type} in ${format} format`);
    // Implementation for format conversion and download
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl h-[80vh]">
        <DialogHeader>
          <DialogTitle>
            {type === 'protein' ? 'Protein Structure Viewer' : 'Ligand Viewer'}
            {type === 'protein' && data?.selectedPocket && ` - Pocket #${data.selectedPocket.rank}`}
          </DialogTitle>
        </DialogHeader>
        <div ref={containerRef} className="w-full h-full" />
      </DialogContent>
    </Dialog>
  );
};

export default Viewer3DModal; 