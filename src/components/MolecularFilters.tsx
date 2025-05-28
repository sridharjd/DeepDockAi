
import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Filter, RotateCcw, CheckCircle, Calculator } from 'lucide-react';

interface MolecularFiltersProps {
  onFiltersChange?: (filters: any) => void;
  onApplyFilters?: (filters: any) => void;
  showApplyButton?: boolean;
  isApplying?: boolean;
}

const MolecularFilters: React.FC<MolecularFiltersProps> = ({
  onFiltersChange,
  onApplyFilters,
  showApplyButton = true,
  isApplying = false,
}) => {
  const [filters, setFilters] = useState({
    mw_min: '',
    mw_max: '',
    logp_min: '',
    logp_max: '',
    hbd_max: '',
    hba_max: '',
    rotatable_bonds_max: '',
    tpsa_max: '',
    lipinski_compliant: false,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [activePreset, setActivePreset] = useState<string | null>(null);

  const validateFilters = (newFilters: typeof filters) => {
    const newErrors: Record<string, string> = {};
    const numericFields = ['mw_min', 'mw_max', 'logp_min', 'logp_max', 'hbd_max', 'hba_max', 'rotatable_bonds_max', 'tpsa_max'];

    numericFields.forEach(field => {
      if (newFilters[field] && isNaN(Number(newFilters[field]))) {
        newErrors[field] = 'Must be a valid number';
      }
      if (newFilters[field] && Number(newFilters[field]) < 0) {
        newErrors[field] = 'Must be non-negative';
      }
    });

    if (newFilters.mw_min && newFilters.mw_max && Number(newFilters.mw_min) > Number(newFilters.mw_max)) {
      newErrors.mw_min = 'Min must be less than Max';
      newErrors.mw_max = 'Max must be greater than Min';
    }
    if (newFilters.logp_min && newFilters.logp_max && Number(newFilters.logp_min) > Number(newFilters.logp_max)) {
      newErrors.logp_min = 'Min must be less than Max';
      newErrors.logp_max = 'Max must be greater than Min';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleFilterChange = (key: string, value: string | boolean) => {
    const newFilters = { ...filters, [key]: value };
    if (validateFilters(newFilters)) {
      setFilters(newFilters);
      onFiltersChange?.(newFilters);
    } else {
      setFilters(newFilters); // Update UI but don't propagate invalid filters
    }
  };

  const applyPreset = (presetFilters: typeof filters, presetName: string) => {
    setFilters(presetFilters);
    setActivePreset(presetName);
    setErrors({});
    onFiltersChange?.(presetFilters);
  };

  const applyLipinskiRules = () => {
    applyPreset({
      mw_min: '150',
      mw_max: '500',
      logp_min: '-0.4',
      logp_max: '5.6',
      hbd_max: '5',
      hba_max: '10',
      rotatable_bonds_max: '',
      tpsa_max: '140',
      lipinski_compliant: true,
    }, 'lipinski');
  };

  const applyDrugLikeFilters = () => {
    applyPreset({
      mw_min: '200',
      mw_max: '800',
      logp_min: '-2',
      logp_max: '6',
      hbd_max: '6',
      hba_max: '12',
      rotatable_bonds_max: '10',
      tpsa_max: '200',
      lipinski_compliant: false,
    }, 'druglike');
  };

  const applyLeadLikeFilters = () => {
    applyPreset({
      mw_min: '100',
      mw_max: '350',
      logp_min: '-1',
      logp_max: '3.5',
      hbd_max: '3',
      hba_max: '7',
      rotatable_bonds_max: '7',
      tpsa_max: '100',
      lipinski_compliant: false,
    }, 'leadlike');
  };

  const resetFilters = () => {
    const emptyFilters = {
      mw_min: '',
      mw_max: '',
      logp_min: '',
      logp_max: '',
      hbd_max: '',
      hba_max: '',
      rotatable_bonds_max: '',
      tpsa_max: '',
      lipinski_compliant: false,
    };
    setFilters(emptyFilters);
    setActivePreset(null);
    setErrors({});
    onFiltersChange?.(emptyFilters);
  };

  const handleApplyFilters = () => {
    if (Object.keys(errors).length === 0) {
      onApplyFilters?.(filters);
    }
  };

  const hasActiveFilters = Object.values(filters).some(val => val !== '' && val !== false);

  return (
    <Card className="border-0 bg-white/60 backdrop-blur-sm">
      <CardHeader>
        <CardTitle className="flex items-center text-lg">
          <Filter className="h-5 w-5 mr-2 text-blue-600" />
          Molecular Filters
        </CardTitle>
        <CardDescription>
          Apply property-based filters to optimize compound selection
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label className="text-sm font-medium">Quick Filters</Label>
          <div className="flex flex-wrap gap-2">
            <Badge
              variant={activePreset === 'lipinski' ? 'default' : 'outline'}
              className="cursor-pointer hover:bg-blue-100 text-xs"
              onClick={applyLipinskiRules}
            >
              <CheckCircle className="h-3 w-3 mr-1" />
              Lipinski's Ro5
            </Badge>
            <Badge
              variant={activePreset === 'druglike' ? 'default' : 'outline'}
              className="cursor-pointer hover:bg-blue-100 text-xs"
              onClick={applyDrugLikeFilters}
            >
              Drug-like
            </Badge>
            <Badge
              variant={activePreset === 'leadlike' ? 'default' : 'outline'}
              className="cursor-pointer hover:bg-blue-100 text-xs"
              onClick={applyLeadLikeFilters}
            >
              Lead-like
            </Badge>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <Label htmlFor="mw-range" className="text-sm font-medium">
              Molecular Weight (Da)
            </Label>
            <div className="flex space-x-2 mt-1">
              <div className="flex-1">
                <Input
                  value={filters.mw_min}
                  onChange={(e) => handleFilterChange('mw_min', e.target.value)}
                  placeholder="Min (150)"
                  className={`bg-white/80 text-sm ${errors.mw_min ? 'border-red-500' : ''}`}
                />
                {errors.mw_min && <p className="text-red-500 text-xs mt-1">{errors.mw_min}</p>}
              </div>
              <div className="flex-1">
                <Input
                  value={filters.mw_max}
                  onChange={(e) => handleFilterChange('mw_max', e.target.value)}
                  placeholder="Max (500)"
                  className={`bg-white/80 text-sm ${errors.mw_max ? 'border-red-500' : ''}`}
                />
                {errors.mw_max && <p className="text-red-500 text-xs mt-1">{errors.mw_max}</p>}
              </div>
            </div>
          </div>

          <div>
            <Label htmlFor="logp-range" className="text-sm font-medium">
              LogP (Lipophilicity)
            </Label>
            <div className="flex space-x-2 mt-1">
              <div className="flex-1">
                <Input
                  value={filters.logp_min}
                  onChange={(e) => handleFilterChange('logp_min', e.target.value)}
                  placeholder="Min (-0.4)"
                  className={`bg-white/80 text-sm ${errors.logp_min ? 'border-red-500' : ''}`}
                />
                {errors.logp_min && <p className="text-red-500 text-xs mt-1">{errors.logp_min}</p>}
              </div>
              <div className="flex-1">
                <Input
                  value={filters.logp_max}
                  onChange={(e) => handleFilterChange('logp_max', e.target.value)}
                  placeholder="Max (5.6)"
                  className={`bg-white/80 text-sm ${errors.logp_max ? 'border-red-500' : ''}`}
                />
                {errors.logp_max && <p className="text-red-500 text-xs mt-1">{errors.logp_max}</p>}
              </div>
            </div>
          </div>

          <div>
            <Label htmlFor="hbd" className="text-sm font-medium">
              H-Bond Donors
            </Label>
            <Input
              value={filters.hbd_max}
              onChange={(e) => handleFilterChange('hbd_max', e.target.value)}
              placeholder="Max (5)"
              className={`bg-white/80 text-sm ${errors.hbd_max ? 'border-red-500' : ''}`}
            />
            {errors.hbd_max && <p className="text-red-500 text-xs mt-1">{errors.hbd_max}</p>}
          </div>

          <div>
            <Label htmlFor="hba" className="text-sm font-medium">
              H-Bond Acceptors
            </Label>
            <Input
              value={filters.hba_max}
              onChange={(e) => handleFilterChange('hba_max', e.target.value)}
              placeholder="Max (10)"
              className={`bg-white/80 text-sm ${errors.hba_max ? 'border-red-500' : ''}`}
            />
            {errors.hba_max && <p className="text-red-500 text-xs mt-1">{errors.hba_max}</p>}
          </div>

          <div>
            <Label htmlFor="rotatable" className="text-sm font-medium">
              Rotatable Bonds
            </Label>
            <Input
              value={filters.rotatable_bonds_max}
              onChange={(e) => handleFilterChange('rotatable_bonds_max', e.target.value)}
              placeholder="Max (10)"
              className={`bg-white/80 text-sm ${errors.rotatable_bonds_max ? 'border-red-500' : ''}`}
            />
            {errors.rotatable_bonds_max && <p className="text-red-500 text-xs mt-1">{errors.rotatable_bonds_max}</p>}
          </div>

          <div>
            <Label htmlFor="tpsa" className="text-sm font-medium">
              TPSA (Topological Polar Surface Area)
            </Label>
            <Input
              value={filters.tpsa_max}
              onChange={(e) => handleFilterChange('tpsa_max', e.target.value)}
              placeholder="Max (140)"
              className={`bg-white/80 text-sm ${errors.tpsa_max ? 'border-red-500' : ''}`}
            />
            {errors.tpsa_max && <p className="text-red-500 text-xs mt-1">{errors.tpsa_max}</p>}
          </div>

          <div className="flex items-center space-x-2">
            <input
              type="checkbox"
              id="lipinski"
              checked={filters.lipinski_compliant}
              onChange={(e) => handleFilterChange('lipinski_compliant', e.target.checked)}
              className="rounded"
            />
            <Label htmlFor="lipinski" className="text-sm">
              Lipinski Rule of Five Compliant Only
            </Label>
          </div>
        </div>

        {showApplyButton && (
          <div className="flex space-x-2 pt-4 border-t">
            <Button
              size="sm"
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-xs"
              disabled={Object.keys(errors).length > 0 || isApplying}
              onClick={handleApplyFilters}
            >
              {isApplying ? (
                <>
                  <Calculator className="h-3 w-3 mr-1 animate-spin" />
                  Applying...
                </>
              ) : (
                <>
                  <Filter className="h-3 w-3 mr-1" />
                  Apply Filters {hasActiveFilters && `(${Object.values(filters).filter(v => v !== '' && v !== false).length})`}
                </>
              )}
            </Button>
            <Button size="sm" variant="outline" className="text-xs" onClick={resetFilters}>
              <RotateCcw className="h-3 w-3" />
            </Button>
          </div>
        )}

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
          <br />
          • TPSA ≤ 140 Ų
        </div>
      </CardContent>
    </Card>
  );
};

export default MolecularFilters;
