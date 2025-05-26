
import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Play, Loader2 } from 'lucide-react';
import { useCreateJob } from '@/hooks/useJobs';
import { useProteins } from '@/hooks/useProteins';
import { useLigands } from '@/hooks/useLigands';

const JobCreationForm = () => {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    job_type: 'docking' as 'docking' | 'screening' | 'optimization',
    protein_id: '',
    ligand_id: '',
    exhaustiveness: 8,
    num_modes: 9,
  });

  const createJob = useCreateJob();
  const { data: proteins } = useProteins();
  const { data: ligands } = useLigands();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      await createJob.mutateAsync({
        name: formData.name,
        description: formData.description,
        job_type: formData.job_type,
        protein_id: formData.protein_id || undefined,
        ligand_id: formData.ligand_id || undefined,
        docking_settings: {
          exhaustiveness: formData.exhaustiveness,
          num_modes: formData.num_modes,
        },
      });
      
      // Reset form
      setFormData({
        name: '',
        description: '',
        job_type: 'docking',
        protein_id: '',
        ligand_id: '',
        exhaustiveness: 8,
        num_modes: 9,
      });
      
    } catch (error) {
      console.error('Error creating job:', error);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Create Docking Job</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="name">Job Name</Label>
            <Input
              id="name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="Enter job name"
              required
            />
          </div>
          
          <div>
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Enter job description"
            />
          </div>
          
          <div>
            <Label htmlFor="job_type">Job Type</Label>
            <Select value={formData.job_type} onValueChange={(value) => setFormData({ ...formData, job_type: value as any })}>
              <SelectTrigger>
                <SelectValue placeholder="Select job type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="docking">Molecular Docking</SelectItem>
                <SelectItem value="screening">Virtual Screening</SelectItem>
                <SelectItem value="optimization">Lead Optimization</SelectItem>
              </SelectContent>
            </Select>
          </div>
          
          <div>
            <Label htmlFor="protein_id">Protein</Label>
            <Select value={formData.protein_id} onValueChange={(value) => setFormData({ ...formData, protein_id: value })}>
              <SelectTrigger>
                <SelectValue placeholder="Select protein" />
              </SelectTrigger>
              <SelectContent>
                {proteins?.map((protein) => (
                  <SelectItem key={protein.id} value={protein.id}>
                    {protein.name} {protein.pdb_id && `(${protein.pdb_id})`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          
          <div>
            <Label htmlFor="ligand_id">Ligand</Label>
            <Select value={formData.ligand_id} onValueChange={(value) => setFormData({ ...formData, ligand_id: value })}>
              <SelectTrigger>
                <SelectValue placeholder="Select ligand" />
              </SelectTrigger>
              <SelectContent>
                {ligands?.map((ligand) => (
                  <SelectItem key={ligand.id} value={ligand.id}>
                    {ligand.name}
                  </SelectItem>
                ))}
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
                max="20"
                value={formData.num_modes}
                onChange={(e) => setFormData({ ...formData, num_modes: parseInt(e.target.value) })}
              />
            </div>
          </div>
          
          <Button type="submit" disabled={createJob.isPending} className="w-full">
            {createJob.isPending ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Creating Job...
              </>
            ) : (
              <>
                <Play className="h-4 w-4 mr-2" />
                Start Docking Job
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
};

export default JobCreationForm;
