import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Play, Settings } from 'lucide-react';

const DockingControls = () => {
  const { toast } = useToast();
  const [isRunning, setIsRunning] = useState(false);

  const handleRunDocking = async () => {
    try {
      setIsRunning(true);
      
      // Get selected items from localStorage
      const selectedLigandIds = JSON.parse(localStorage.getItem('selectedLigandsForDocking') || '[]');
      const selectedProteinIds = JSON.parse(localStorage.getItem('selectedProteinsForDocking') || '[]');

      // Validate selections with more detailed messages
      if (selectedLigandIds.length === 0) {
        toast({
          variant: "destructive",
          title: "No Ligands Selected",
          description: "Please go to the Ligand Workflow page and select ligands for docking",
        });
        return;
      }

      if (selectedProteinIds.length === 0) {
        toast({
          variant: "destructive",
          title: "No Proteins Selected",
          description: "Please go to the Protein Workflow page and select proteins for docking",
        });
        return;
      }

      // Get docking parameters
      const exhaustiveness = parseInt((document.getElementById('exhaustiveness') as HTMLInputElement)?.value || '8');
      const numModes = parseInt((document.getElementById('numModes') as HTMLInputElement)?.value || '9');
      const energyRange = parseFloat((document.getElementById('energyRange') as HTMLInputElement)?.value || '3');
      const seed = parseInt((document.getElementById('seed') as HTMLInputElement)?.value || '0');

      // Log the request data for debugging
      console.log('Docking request data:', {
        ligand_ids: selectedLigandIds,
        protein_ids: selectedProteinIds,
        parameters: {
          exhaustiveness,
          num_modes: numModes,
          energy_range: energyRange,
          seed
        }
      });

      // Log the IDs being sent for debugging
      console.log('Sending to API - Ligand IDs:', selectedLigandIds);
      console.log('Sending to API - Protein IDs:', selectedProteinIds);

      const response = await fetch('/api/docking/run', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        },
        body: JSON.stringify({
          ligand_ids: selectedLigandIds,
          protein_ids: selectedProteinIds,
          parameters: {
            exhaustiveness,
            num_modes: numModes,
            energy_range: energyRange,
            seed
          }
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to start docking');
      }

      const result = await response.json();
      
      toast({
        title: "Docking Started",
        description: `Docking job started with ${selectedLigandIds.length} ligands and ${selectedProteinIds.length} proteins`,
      });
    } catch (error) {
      console.error('Error running docking:', error);
      toast({
        variant: "destructive",
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to start docking",
      });
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-4">
          <div>
            <Label htmlFor="exhaustiveness">Exhaustiveness</Label>
            <Input
              id="exhaustiveness"
              type="number"
              defaultValue={8}
              min={1}
              max={20}
            />
          </div>
          <div>
            <Label htmlFor="numModes">Number of Modes</Label>
            <Input
              id="numModes"
              type="number"
              defaultValue={9}
              min={1}
              max={20}
            />
          </div>
        </div>
        <div className="space-y-4">
          <div>
            <Label htmlFor="energyRange">Energy Range (kcal/mol)</Label>
            <Input
              id="energyRange"
              type="number"
              defaultValue={3}
              min={0}
              max={10}
              step={0.1}
            />
          </div>
          <div>
            <Label htmlFor="seed">Random Seed</Label>
            <Input
              id="seed"
              type="number"
              defaultValue={0}
              min={0}
            />
          </div>
        </div>
      </div>

      <div className="flex justify-end space-x-4">
        <Button variant="outline">
          <Settings className="h-4 w-4 mr-2" />
          Advanced Settings
        </Button>
        <Button onClick={handleRunDocking} disabled={isRunning}>
          <Play className="h-4 w-4 mr-2" />
          {isRunning ? 'Running...' : 'Start Docking'}
        </Button>
      </div>
    </div>
  );
};

export default DockingControls; 