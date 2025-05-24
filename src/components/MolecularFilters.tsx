
import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Filter, RotateCcw } from 'lucide-react';

const MolecularFilters = () => {
  return (
    <Card className="border-0 bg-white/60 backdrop-blur-sm">
      <CardHeader>
        <CardTitle className="flex items-center text-lg">
          <Filter className="h-5 w-5 mr-2 text-blue-600" />
          Molecular Filters
        </CardTitle>
        <CardDescription>
          Apply Lipinski's Rule of Five and custom property filters
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-3">
          <div>
            <Label htmlFor="mw-range" className="text-sm font-medium">
              Molecular Weight (Da)
            </Label>
            <div className="flex space-x-2 mt-1">
              <Input 
                id="mw-min" 
                placeholder="Min (150)" 
                className="bg-white/80 text-sm" 
              />
              <Input 
                id="mw-max" 
                placeholder="Max (500)" 
                className="bg-white/80 text-sm" 
              />
            </div>
          </div>
          
          <div>
            <Label htmlFor="logp-range" className="text-sm font-medium">
              LogP
            </Label>
            <div className="flex space-x-2 mt-1">
              <Input 
                id="logp-min" 
                placeholder="Min (-0.4)" 
                className="bg-white/80 text-sm" 
              />
              <Input 
                id="logp-max" 
                placeholder="Max (5.6)" 
                className="bg-white/80 text-sm" 
              />
            </div>
          </div>
          
          <div>
            <Label htmlFor="hbd" className="text-sm font-medium">
              H-Bond Donors
            </Label>
            <Input 
              id="hbd" 
              placeholder="Max (5)" 
              className="bg-white/80 text-sm mt-1" 
            />
          </div>
          
          <div>
            <Label htmlFor="hba" className="text-sm font-medium">
              H-Bond Acceptors
            </Label>
            <Input 
              id="hba" 
              placeholder="Max (10)" 
              className="bg-white/80 text-sm mt-1" 
            />
          </div>
        </div>
        
        <div className="border-t pt-4">
          <Label className="text-sm font-medium mb-2 block">Quick Filters</Label>
          <div className="flex flex-wrap gap-2">
            <Badge 
              variant="secondary" 
              className="cursor-pointer hover:bg-blue-100 text-xs"
            >
              Lipinski's Ro5
            </Badge>
            <Badge 
              variant="outline" 
              className="cursor-pointer hover:bg-blue-50 text-xs"
            >
              Drug-like
            </Badge>
            <Badge 
              variant="outline" 
              className="cursor-pointer hover:bg-blue-50 text-xs"
            >
              Lead-like
            </Badge>
          </div>
        </div>
        
        <div className="flex space-x-2 pt-4 border-t">
          <Button size="sm" className="flex-1 bg-blue-600 hover:bg-blue-700 text-xs">
            Apply Filters
          </Button>
          <Button size="sm" variant="outline" className="text-xs">
            <RotateCcw className="h-3 w-3" />
          </Button>
        </div>
        
        <div className="text-xs text-slate-500 bg-slate-50 p-3 rounded-lg">
          <strong>Lipinski's Rule of Five:</strong>
          <br />
          • MW ≤ 500 Da
          <br />
          • LogP ≤ 5
          <br />
          • HBD ≤ 5
          <br />
          • HBA ≤ 10
        </div>
      </CardContent>
    </Card>
  );
};

export default MolecularFilters;
