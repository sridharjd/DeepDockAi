
import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useCreateJob } from '@/hooks/useJobs';

interface Pocket {
  id: string;
  score: number;
}
interface Protein {
  id: string;
  name: string;
  pockets?: Pocket[];
  // ...other fields as needed
}

interface JobCreationFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedProteins: Protein[];
  selectedLigands: string[];
}

const JobCreationForm: React.FC<JobCreationFormProps> = ({
  open,
  onOpenChange,
  selectedProteins,
  selectedLigands
}) => {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    job_type: 'docking' as 'docking' | 'screening' | 'optimization',
    exhaustiveness: 8,
    num_modes: 9
  });

  const createJobMutation = useCreateJob();
  const [showGlobalDockingWarning, setShowGlobalDockingWarning] = useState(false);
  const [selectedPockets, setSelectedPockets] = useState<Record<string, string>>({});

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (selectedProteins.length === 0 || selectedLigands.length === 0) {
      return;
    }

    // Check if all selected proteins have a pocket selected
    const missingPocket = selectedProteins.some(p => !selectedPockets[p.id]);
    if (missingPocket) {
      setShowGlobalDockingWarning(true);
      return;
    }

    const jobData = {
      name: formData.name,
      description: formData.description,
      type: 'docking' as const,
      job_type: formData.job_type,
      status: 'pending' as const,
      progress: 0,
      protein_id: selectedProteins[0].id,
      ligand_id: selectedLigands[0],
      docking_settings: {
        exhaustiveness: formData.exhaustiveness,
        num_modes: formData.num_modes
      }
    };

    createJobMutation.mutate(jobData);
    onOpenChange(false);
    setFormData({
      name: '',
      description: '',
      job_type: 'docking',
      exhaustiveness: 8,
      num_modes: 9
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Create Docking Job</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="name">Job Name</Label>
            <Input
              id="name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
          </div>
          
          <div>
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />
          </div>

          <div>
            <Label htmlFor="job_type">Job Type</Label>
            <Select value={formData.job_type} onValueChange={(value: 'docking' | 'screening' | 'optimization') => setFormData({ ...formData, job_type: value })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="docking">Docking</SelectItem>
                <SelectItem value="screening">Screening</SelectItem>
                <SelectItem value="optimization">Optimization</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="exhaustiveness">Exhaustiveness</Label>
              <Input
                id="exhaustiveness"
                type="number"
                min="1"
                max="32"
                value={formData.exhaustiveness}
                onChange={(e) => setFormData({ ...formData, exhaustiveness: parseInt(e.target.value) })}
              />
            </div>
            <div>
              <Label htmlFor="num_modes">Number of Modes</Label>
              <Input
                id="num_modes"
                type="number"
                min="1"
                max="100"
                value={formData.num_modes}
                onChange={(e) => setFormData({ ...formData, num_modes: parseInt(e.target.value) })}
              />
            </div>
          </div>

          {selectedProteins.map(protein => (
            <div key={protein.id} style={{ marginBottom: 12 }}>
              <div>{protein.name}</div>
              <select
                value={selectedPockets[protein.id] || ''}
                onChange={e => setSelectedPockets({ ...selectedPockets, [protein.id]: e.target.value })}
              >
                <option value="">Select Pocket</option>
                {(protein.pockets || []).map(pocket => (
                  <option key={pocket.id} value={pocket.id}>
                    {pocket.id} (Score: {pocket.score})
                  </option>
                ))}
              </select>
            </div>
          ))}

          {showGlobalDockingWarning && (
            <div style={{ color: 'orange', marginBottom: 8 }}>
              Warning: You have not selected a pocket for all proteins. Docking will be performed globally (not recommended). Are you sure you want to continue?
              <button onClick={() => { setShowGlobalDockingWarning(false); /* proceed with global docking */ }}>Yes, continue</button>
              <button onClick={() => setShowGlobalDockingWarning(false)}>Cancel</button>
            </div>
          )}

          <div className="flex justify-end space-x-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createJobMutation.isPending}>
              Create Job
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default JobCreationForm;
