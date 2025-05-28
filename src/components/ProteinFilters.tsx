
import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Slider } from '@/components/ui/slider';
import { Filter } from 'lucide-react';

const ProteinFilters = () => {
  const [filters, setFilters] = useState({
    resolution: [0, 3],
    molecularWeight: [0, 200],
    method: '',
    organism: '',
    hasLigand: false,
    hasStructureFactor: false,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center">
          <Filter className="h-5 w-5 mr-2 text-blue-600" />
          Protein Filters
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <div className="space-y-2">
            <Label>Resolution (Å)</Label>
            <Slider
              value={filters.resolution}
              onValueChange={(value) => setFilters(prev => ({ ...prev, resolution: value }))}
              max={5}
              min={0}
              step={0.1}
              className="w-full"
            />
            <div className="flex justify-between text-sm text-gray-500">
              <span>{filters.resolution[0].toFixed(1)} Å</span>
              <span>{filters.resolution[1].toFixed(1)} Å</span>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Molecular Weight (kDa)</Label>
            <Slider
              value={filters.molecularWeight}
              onValueChange={(value) => setFilters(prev => ({ ...prev, molecularWeight: value }))}
              max={500}
              min={0}
              step={5}
              className="w-full"
            />
            <div className="flex justify-between text-sm text-gray-500">
              <span>{filters.molecularWeight[0]} kDa</span>
              <span>{filters.molecularWeight[1]} kDa</span>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="method">Experimental Method</Label>
            <Select value={filters.method} onValueChange={(value) => setFilters(prev => ({ ...prev, method: value }))}>
              <SelectTrigger>
                <SelectValue placeholder="All methods" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All methods</SelectItem>
                <SelectItem value="x-ray">X-ray Crystallography</SelectItem>
                <SelectItem value="nmr">NMR Spectroscopy</SelectItem>
                <SelectItem value="cryo-em">Cryo-EM</SelectItem>
                <SelectItem value="electron-microscopy">Electron Microscopy</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="organism">Organism</Label>
            <Select value={filters.organism} onValueChange={(value) => setFilters(prev => ({ ...prev, organism: value }))}>
              <SelectTrigger>
                <SelectValue placeholder="All organisms" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All organisms</SelectItem>
                <SelectItem value="homo-sapiens">Homo sapiens</SelectItem>
                <SelectItem value="escherichia-coli">Escherichia coli</SelectItem>
                <SelectItem value="mus-musculus">Mus musculus</SelectItem>
                <SelectItem value="saccharomyces-cerevisiae">Saccharomyces cerevisiae</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-3">
            <div className="flex items-center space-x-2">
              <Checkbox 
                id="has-ligand"
                checked={filters.hasLigand}
                onCheckedChange={(checked) => setFilters(prev => ({ ...prev, hasLigand: checked as boolean }))}
              />
              <Label htmlFor="has-ligand">Has bound ligand</Label>
            </div>
            
            <div className="flex items-center space-x-2">
              <Checkbox 
                id="has-structure-factor"
                checked={filters.hasStructureFactor}
                onCheckedChange={(checked) => setFilters(prev => ({ ...prev, hasStructureFactor: checked as boolean }))}
              />
              <Label htmlFor="has-structure-factor">Has structure factors</Label>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="search">Search Keywords</Label>
            <Input 
              id="search"
              placeholder="enzyme, kinase, receptor..."
              className="w-full"
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default ProteinFilters;
