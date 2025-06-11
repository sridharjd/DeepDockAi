import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Upload, Loader2 } from 'lucide-react';
import { useCreateProtein } from '@/hooks/useProteins';
import { useFileUpload } from '@/hooks/useFileUpload';

const ProteinUploadForm = () => {
  const [formData, setFormData] = useState({
    name: '',
    pdb_id: '',
    uniprot_id: '',
    description: '',
  });
  const [file, setFile] = useState<File | null>(null);
  
  const createProtein = useCreateProtein();
  const { uploadFile, uploading } = useFileUpload();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      let fileData = null;
      
      if (file) {
        fileData = await uploadFile(file, 'protein-structures', 'uploads');
      }
      
      await createProtein.mutateAsync({
        name: formData.name,
        pdb_id: formData.pdb_id || undefined,
        uniprot_id: formData.uniprot_id || undefined,
        description: formData.description || undefined,
        file_path: fileData?.path,
        file_url: fileData?.url,
        preparation_status: 'pending',
        preparation_settings: {},
      });
      
      // Reset form
      setFormData({ name: '', pdb_id: '', uniprot_id: '', description: '' });
      setFile(null);
      
    } catch (error) {
      console.error('Error creating protein:', error);
    }
  };

  const isLoading = createProtein.isPending || uploading;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Upload Protein Structure</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="name">Protein Name</Label>
            <Input
              id="name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="Enter protein name"
              required
            />
          </div>
          
          <div>
            <Label htmlFor="pdb_id">PDB ID (Optional)</Label>
            <Input
              id="pdb_id"
              value={formData.pdb_id}
              onChange={(e) => setFormData({ ...formData, pdb_id: e.target.value })}
              placeholder="e.g., 1HSG"
            />
          </div>
          
          <div>
            <Label htmlFor="uniprot_id">UniProt ID (Optional)</Label>
            <Input
              id="uniprot_id"
              value={formData.uniprot_id}
              onChange={(e) => setFormData({ ...formData, uniprot_id: e.target.value })}
              placeholder="e.g., P12345"
            />
          </div>
          
          <div>
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Enter protein description"
            />
          </div>
          
          <div>
            <Label htmlFor="file">Structure File</Label>
            <Input
              id="file"
              type="file"
              accept=".pdb,.pdbqt,.mol2"
              onChange={handleFileChange}
              className="cursor-pointer"
            />
          </div>
          
          <Button type="submit" disabled={isLoading} className="w-full">
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Uploading...
              </>
            ) : (
              <>
                <Upload className="h-4 w-4 mr-2" />
                Upload Protein
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
};

export default ProteinUploadForm;
