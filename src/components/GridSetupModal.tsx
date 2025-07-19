
import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Grid3X3, Settings, Save } from 'lucide-react';
import { Protein } from '@/hooks/useProteins';

interface GridSetupModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  protein: Protein;
  onSave: (gridSettings: any) => void;
}

const GridSetupModal: React.FC<GridSetupModalProps> = ({
  open,
  onOpenChange,
  protein,
  onSave
}) => {
  // Provide default values if grid_settings is undefined
  const defaultGridSettings = {
    auto_grid: true,
    center_x: 0,
    center_y: 0,
    center_z: 0,
    size_x: 20,
    size_y: 20,
    size_z: 20,
  };

  const [gridSettings, setGridSettings] = useState({
    auto_grid: protein?.grid_settings?.auto_grid ?? defaultGridSettings.auto_grid,
    center_x: protein?.grid_settings?.center_x ?? defaultGridSettings.center_x,
    center_y: protein?.grid_settings?.center_y ?? defaultGridSettings.center_y,
    center_z: protein?.grid_settings?.center_z ?? defaultGridSettings.center_z,
    size_x: protein?.grid_settings?.size_x ?? defaultGridSettings.size_x,
    size_y: protein?.grid_settings?.size_y ?? defaultGridSettings.size_y,
    size_z: protein?.grid_settings?.size_z ?? defaultGridSettings.size_z,
  });

  const handleSave = () => {
    onSave(gridSettings);
    onOpenChange(false);
  };

  const handleAutoGrid = () => {
    if (!protein?.structure) return;
    const atoms = protein.structure.atoms || [];
    if (atoms.length === 0) return;
    const xs = atoms.map(a => a.x);
    const ys = atoms.map(a => a.y);
    const zs = atoms.map(a => a.z);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const minZ = Math.min(...zs), maxZ = Math.max(...zs);
    const center = {
      x: (maxX + minX) / 2,
      y: (maxY + minY) / 2,
      z: (maxZ + minZ) / 2
    };
    const size = {
      x: maxX - minX + 4,
      y: maxY - minY + 4,
      z: maxZ - minZ + 4
    };
    setGridSettings({ ...gridSettings, center_x: center.x, center_y: center.y, center_z: center.z, size_x: size.x, size_y: size.y, size_z: size.z });
    setAutoGridMessage('Grid set to protein bounding box.');
  };

  const [autoGridMessage, setAutoGridMessage] = useState<string | null>(null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center">
            <Grid3X3 className="h-5 w-5 mr-2 text-blue-600" />
            Grid Setup - {protein?.name || 'Protein'}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Grid Configuration</CardTitle>
              <CardDescription>
                Configure the docking grid for molecular docking simulations
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center space-x-2">
                <Switch
                  id="auto-grid"
                  checked={gridSettings.auto_grid}
                  onCheckedChange={(checked) => 
                    setGridSettings({ ...gridSettings, auto_grid: checked })
                  }
                />
                <Label htmlFor="auto-grid">Auto Grid (covers entire protein)</Label>
              </div>

              {!gridSettings.auto_grid && (
                <>
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <Label htmlFor="center-x">Center X (Å)</Label>
                      <Input
                        id="center-x"
                        type="number"
                        step="0.1"
                        value={gridSettings.center_x}
                        onChange={(e) => 
                          setGridSettings({ 
                            ...gridSettings, 
                            center_x: parseFloat(e.target.value) || 0 
                          })
                        }
                      />
                    </div>
                    <div>
                      <Label htmlFor="center-y">Center Y (Å)</Label>
                      <Input
                        id="center-y"
                        type="number"
                        step="0.1"
                        value={gridSettings.center_y}
                        onChange={(e) => 
                          setGridSettings({ 
                            ...gridSettings, 
                            center_y: parseFloat(e.target.value) || 0 
                          })
                        }
                      />
                    </div>
                    <div>
                      <Label htmlFor="center-z">Center Z (Å)</Label>
                      <Input
                        id="center-z"
                        type="number"
                        step="0.1"
                        value={gridSettings.center_z}
                        onChange={(e) => 
                          setGridSettings({ 
                            ...gridSettings, 
                            center_z: parseFloat(e.target.value) || 0 
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <Label htmlFor="size-x">Size X (Å)</Label>
                      <Input
                        id="size-x"
                        type="number"
                        min="1"
                        value={gridSettings.size_x}
                        onChange={(e) => 
                          setGridSettings({ 
                            ...gridSettings, 
                            size_x: parseInt(e.target.value) || 20 
                          })
                        }
                      />
                    </div>
                    <div>
                      <Label htmlFor="size-y">Size Y (Å)</Label>
                      <Input
                        id="size-y"
                        type="number"
                        min="1"
                        value={gridSettings.size_y}
                        onChange={(e) => 
                          setGridSettings({ 
                            ...gridSettings, 
                            size_y: parseInt(e.target.value) || 20 
                          })
                        }
                      />
                    </div>
                    <div>
                      <Label htmlFor="size-z">Size Z (Å)</Label>
                      <Input
                        id="size-z"
                        type="number"
                        min="1"
                        value={gridSettings.size_z}
                        onChange={(e) => 
                          setGridSettings({ 
                            ...gridSettings, 
                            size_z: parseInt(e.target.value) || 20 
                          })
                        }
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="bg-blue-50 p-4 rounded-lg">
                <p className="text-sm text-blue-700">
                  {gridSettings.auto_grid 
                    ? "Auto grid will automatically cover the entire protein structure."
                    : `Manual grid: Center (${gridSettings.center_x}, ${gridSettings.center_y}, ${gridSettings.center_z}) Å, Size ${gridSettings.size_x}×${gridSettings.size_y}×${gridSettings.size_z} Å`
                  }
                </p>
              </div>

              <Button onClick={handleAutoGrid} className="w-full">
                Auto Grid (Protein Bounding Box)
              </Button>
              {autoGridMessage && <div className="text-green-600 text-sm mt-2">{autoGridMessage}</div>}
            </CardContent>
          </Card>

          <div className="flex justify-end space-x-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave}>
              <Save className="h-4 w-4 mr-2" />
              Save Grid Settings
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default GridSetupModal;
