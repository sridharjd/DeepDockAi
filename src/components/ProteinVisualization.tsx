import React, { useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client'; // Add Socket.IO
import * as $3Dmol from '3dmol';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Eye, Download, RotateCcw, ZoomIn, ZoomOut, Palette, Loader2 } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { debounce } from 'lodash';
import { useAuth } from '@/contexts/AuthContext'; // Add AuthContext for user ID

interface ProteinVisualizationProps {
  selectedProtein: string | null;
  fileContent: string | null;
}

interface ProteinDetails {
  pdb_id?: string;
  resolution?: string;
  method?: string;
  chains?: string;
  residues?: string;
  preparation_settings?: {
    remove_water: boolean;
    add_hydrogens: boolean;
    assign_charges: boolean;
    remove_heteroatoms: boolean;
    optimize_side_chains: boolean;
    ph: number;
    output_format: string;
  };
  preparation_status_details?: { // Add actual status details
    remove_water?: 'completed' | 'skipped';
    add_hydrogens?: 'completed' | 'skipped';
    assign_charges?: 'completed' | 'skipped';
    remove_heteroatoms?: 'completed' | 'skipped';
    optimize_side_chains?: 'completed' | 'skipped';
  };
}

const socket = io('http://localhost:5000', { withCredentials: true }); // Initialize Socket.IO

const hslToHex = (h: number, s: number, l: number): string => {
  l /= 100;
  const a = (s * Math.min(l, 1 - l)) / 100;
  const f = (n: number) => {
    const k = (n + h * 360 / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
};

const ProteinVisualization = ({ selectedProtein, fileContent }: ProteinVisualizationProps) => {
  const viewerRef = useRef<HTMLDivElement>(null);
  const viewerInstanceRef = useRef<any>(null);
  const [proteinDetails, setProteinDetails] = useState<ProteinDetails | null>(null);
  const [style, setStyle] = useState<'cartoon' | 'stick' | 'surface'>('cartoon');
  const [colorScheme, setColorScheme] = useState<'byChain' | 'byElement' | 'gradient'>('gradient');
  const [isLoadingViewer, setIsLoadingViewer] = useState(false);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth(); // Get user for Socket.IO

  const fetchProteinDetails = useCallback(async () => {
    if (!selectedProtein) return;
    setIsLoadingDetails(true);
    setError(null);
    try {
      const details = await apiClient.request<ProteinDetails>(`/proteins/${selectedProtein}`);
      setProteinDetails(details);
    } catch (error) {
      console.error('Error fetching protein details:', error);
      setError('Failed to fetch protein details.');
    } finally {
      setIsLoadingDetails(false);
    }
  }, [selectedProtein]);

  useEffect(() => {
    fetchProteinDetails();
  }, [fetchProteinDetails]);

  // Set up Socket.IO for real-time updates
  useEffect(() => {
    if (!user || !selectedProtein) return;

    socket.on('connect', () => {
      socket.emit('join', user.id);
    });

    socket.on('preparation-update', ({ proteinId, status }) => {
      if (proteinId === selectedProtein && (status === 'completed' || status === 'failed')) {
        fetchProteinDetails(); // Refetch details when preparation updates
      }
    });

    return () => {
      socket.off('connect');
      socket.off('preparation-update');
      socket.emit('leave', user.id);
    };
  }, [user, selectedProtein, fetchProteinDetails]);

  useEffect(() => {
    if (selectedProtein && fileContent && viewerRef.current) {
      const timer = setTimeout(() => {
        initializeViewer();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [selectedProtein, fileContent]);

  const applyStyleAndColorDebounced = useCallback(
    debounce(() => {
      if (!viewerInstanceRef.current) return;

      setIsLoadingViewer(true);
      try {
        viewerInstanceRef.current.removeAllModels();
        viewerInstanceRef.current.addModel(fileContent, 'pdbqt');
        applyStyleAndColor();
        viewerInstanceRef.current.zoomTo({ animationDuration: 1000 });
        viewerInstanceRef.current.render();
      } catch (error) {
        console.error('Error applying style and color:', error);
        setError('Failed to apply visualization style.');
      } finally {
        setIsLoadingViewer(false);
      }
    }, 300),
    [fileContent, style, colorScheme]
  );

  useEffect(() => {
    applyStyleAndColorDebounced();
    return () => {
      applyStyleAndColorDebounced.cancel();
    };
  }, [style, colorScheme, applyStyleAndColorDebounced]);

  const initializeViewer = () => {
    if (!viewerRef.current || !fileContent) return;

    const rect = viewerRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      console.warn('Viewer container has invalid dimensions:', rect);
      setError('Viewer container has invalid dimensions.');
      return;
    }

    viewerRef.current.innerHTML = '';

    try {
      viewerInstanceRef.current = $3Dmol.createViewer(viewerRef.current, {
        backgroundColor: 'white',
      });

      viewerInstanceRef.current.resize(rect.width, rect.height);
      viewerInstanceRef.current.addModel(fileContent, 'pdbqt');
      applyStyleAndColor();
      viewerInstanceRef.current.zoomTo({ animationDuration: 1000 });
      viewerInstanceRef.current.rotate(45, 'y', 500);
      viewerInstanceRef.current.zoom(1.2, 500);
      viewerInstanceRef.current.render();
    } catch (error) {
      console.error('Error initializing 3Dmol.js viewer:', error);
      setError('Failed to initialize 3D viewer.');
    }
  };

  const applyStyleAndColor = () => {
    if (!viewerInstanceRef.current) return;

    viewerInstanceRef.current.setStyle({}, {});

    const getColor = () => {
      switch (colorScheme) {
        case 'byChain':
          return 'chain';
        case 'byElement':
          return 'element';
        case 'gradient':
          return (atom: any) => {
            const index = atom.index || 0;
            const resi = atom.resi !== undefined && atom.resi !== null ? atom.resi : index;

            const model = viewerInstanceRef.current.getModel(0);
            const atoms = model.selectedAtoms({});
            const maxResi = atoms.reduce((max: number, atom: any) => Math.max(max, atom.resi || 0), 0) || 1000;
            const maxIndex = atoms.length || 1000;

            const value = atom.resi !== undefined && atom.resi !== null ? resi : index;
            const maxValue = atom.resi !== undefined && atom.resi !== null ? maxResi : maxIndex;

            const fraction = value / maxValue;
            const hue = (1 - fraction) * 240 / 360;

            const hexColor = hslToHex(hue, 90, 50);
            if (!/^#[0-9A-F]{6}$/i.test(hexColor)) {
              console.warn(`Invalid hex color generated: ${hexColor}, falling back to default`);
              return '#FF0000';
            }
            return hexColor;
          };
        default:
          return 'chain';
      }
    };

    const color = getColor();

    switch (style) {
      case 'cartoon':
        viewerInstanceRef.current.setStyle({}, {
          cartoon: {
            color: color,
            arrows: true,
            tubes: false,
            thickness: 0.8,
          },
        });
        break;
      case 'stick':
        viewerInstanceRef.current.setStyle({}, {
          stick: {
            radius: 0.2,
            color: color,
            singleBonds: true,
          },
        });
        break;
      case 'surface':
        viewerInstanceRef.current.setStyle({}, {
          cartoon: { color: color, opacity: 0.3 },
        });
        viewerInstanceRef.current.addSurface($3Dmol.SurfaceType.VDW, {
          opacity: 0.85,
          color: color,
        });
        break;
      default:
        viewerInstanceRef.current.setStyle({}, {
          cartoon: { color: color },
        });
    }
  };

  const handleResetView = () => {
    if (viewerInstanceRef.current) {
      viewerInstanceRef.current.zoomTo({ animationDuration: 1000 });
      viewerInstanceRef.current.rotate(0, 'y', 500);
      viewerInstanceRef.current.zoom(1.2, 500);
      viewerInstanceRef.current.render();
    }
  };

  const handleZoomIn = () => {
    if (viewerInstanceRef.current) {
      viewerInstanceRef.current.zoom(1.3);
      viewerInstanceRef.current.render();
    }
  };

  const handleZoomOut = () => {
    if (viewerInstanceRef.current) {
      viewerInstanceRef.current.zoom(0.7);
      viewerInstanceRef.current.render();
    }
  };

  const handleChangeColor = () => {
    const schemes: ('byChain' | 'byElement' | 'gradient')[] = ['byChain', 'byElement', 'gradient'];
    const currentIndex = schemes.indexOf(colorScheme);
    const nextScheme = schemes[(currentIndex + 1) % schemes.length];
    setColorScheme(nextScheme);
  };

  const handleExportImage = () => {
    if (viewerInstanceRef.current) {
      const pngData = viewerInstanceRef.current.pngURI();
      const link = document.createElement('a');
      link.href = pngData;
      link.download = `protein_structure_${selectedProtein || 'unknown'}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    }
  };

  const handleKeyDown = (
    event: React.KeyboardEvent,
    action: () => void,
    styleOption?: 'cartoon' | 'stick' | 'surface'
  ) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (styleOption) {
        setStyle(styleOption);
      } else {
        action();
      }
    }
  };

  if (!selectedProtein || !fileContent) {
    return (
      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle className="flex items-center text-2xl font-semibold text-gray-800">
            <Eye className="h-6 w-6 mr-2 text-indigo-600" />
            3D Protein Visualization
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-16">
            <Eye className="h-16 w-16 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-600 text-lg mb-2">No protein selected</p>
            <p className="text-sm text-gray-500">Select a protein to view its 3D structure.</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* 3D Viewer Section */}
      <div className="lg:col-span-2">
        <Card className="shadow-lg">
          <CardHeader className="bg-gradient-to-r from-indigo-50 to-blue-50">
            <CardTitle className="flex items-center justify-between text-2xl font-semibold text-gray-800">
              <div className="flex items-center">
                <Eye className="h-6 w-6 mr-2 text-indigo-600" />
                3D Structure Viewer
              </div>
              <div className="flex space-x-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleResetView}
                  onKeyDown={(e) => handleKeyDown(e, handleResetView)}
                  className="hover:bg-indigo-100 focus:ring-2 focus:ring-indigo-500"
                  title="Reset View"
                  aria-label="Reset view to default position"
                  tabIndex={0}
                >
                  <RotateCcw className="h-4 w-4" />
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleZoomIn}
                  onKeyDown={(e) => handleKeyDown(e, handleZoomIn)}
                  className="hover:bg-indigo-100 focus:ring-2 focus:ring-indigo-500"
                  title="Zoom In"
                  aria-label="Zoom in on the protein structure"
                  tabIndex={0}
                >
                  <ZoomIn className="h-4 w-4" />
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleZoomOut}
                  onKeyDown={(e) => handleKeyDown(e, handleZoomOut)}
                  className="hover:bg-indigo-100 focus:ring-2 focus:ring-indigo-500"
                  title="Zoom Out"
                  aria-label="Zoom out from the protein structure"
                  tabIndex={0}
                >
                  <ZoomOut className="h-4 w-4" />
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleChangeColor}
                  onKeyDown={(e) => handleKeyDown(e, handleChangeColor)}
                  className="hover:bg-indigo-100 focus:ring-2 focus:ring-indigo-500"
                  title="Change Color Scheme"
                  aria-label={`Change color scheme to ${colorScheme === 'byChain' ? 'by element' : colorScheme === 'byElement' ? 'gradient' : 'by chain'}`}
                  tabIndex={0}
                >
                  <Palette className="h-4 w-4 mr-1" />
                  <span className="capitalize">{colorScheme.replace('by', '')}</span>
                </Button>
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6">
            {error && (
              <div className="mb-4 p-3 bg-red-100 text-white rounded-lg">
                {error}
              </div>
            )}
            <div className="relative">
              {isLoadingViewer && (
                <div className="absolute inset-0 flex items-center justify-center bg-gray-100 bg-opacity-50">
                  <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
                </div>
              )}
              <div
                ref={viewerRef}
                className="w-full rounded-lg border border-gray-200 shadow-inner"
                style={{ height: '500px', position: 'relative' }}
                aria-label="3D protein structure viewer"
              />
            </div>
            <div className="flex justify-between items-center mt-4">
              <div className="flex space-x-2">
                <Badge
                  variant={style === 'cartoon' ? 'default' : 'outline'}
                  onClick={() => setStyle('cartoon')}
                  onKeyDown={(e) => handleKeyDown(e, () => {}, 'cartoon')}
                  className={`cursor-pointer transition-colors focus:ring-2 focus:ring-indigo-500 ${style === 'cartoon' ? 'bg-blue-600 text-white hover:bg-blue-700' : 'hover:bg-blue-100'}`}
                  tabIndex={0}
                  aria-label="Set visualization style to cartoon"
                >
                  Cartoon
                </Badge>
                <Badge
                  variant={style === 'stick' ? 'default' : 'outline'}
                  onClick={() => setStyle('stick')}
                  onKeyDown={(e) => handleKeyDown(e, () => {}, 'stick')}
                  className={`cursor-pointer transition-colors focus:ring-2 focus:ring-indigo-500 ${style === 'stick' ? 'bg-blue-600 text-white hover:bg-blue-700' : 'hover:bg-blue-100'}`}
                  tabIndex={0}
                  aria-label="Set visualization style to stick"
                >
                  Stick
                </Badge>
                <Badge
                  variant={style === 'surface' ? 'default' : 'outline'}
                  onClick={() => setStyle('surface')}
                  onKeyDown={(e) => handleKeyDown(e, () => {}, 'surface')}
                  className={`cursor-pointer transition-colors focus:ring-2 focus:ring-indigo-500 ${style === 'surface' ? 'bg-blue-600 text-white hover:bg-blue-700' : 'hover:bg-blue-100'}`}
                  tabIndex={0}
                  aria-label="Set visualization style to surface"
                >
                  Surface
                </Badge>
              </div>
              <Button
                size="sm"
                onClick={handleExportImage}
                onKeyDown={(e) => handleKeyDown(e, handleExportImage)}
                className="bg-blue-600 hover:bg-blue-700 text-white focus:ring-2 focus:ring-blue-500"
                tabIndex={0}
                aria-label="Export current view as PNG image"
              >
                <Download className="h-4 w-4 mr-2" />
                Export Image
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Protein Details Section */}
      <div className="space-y-6">
        {/* Structure Information Card */}
        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="text-xl font-semibold text-gray-800">Structure Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {isLoadingDetails ? (
              <div className="text-center py-4">
                <Loader2 className="h-6 w-6 animate-spin text-indigo-600 mx-auto" />
                <p className="text-sm text-gray-500 mt-2">Loading details...</p>
              </div>
            ) : (
              <>
                <div>
                  <Label className="text-sm font-medium text-gray-500">PDB ID</Label>
                  <p className="font-mono text-gray-800">{proteinDetails?.pdb_id || 'N/A'}</p>
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-500">Resolution</Label>
                  <p className="text-gray-800">{proteinDetails?.resolution || 'N/A'}</p>
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-500">Method</Label>
                  <p className="text-gray-800">{proteinDetails?.method || 'N/A'}</p>
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-500">Chains</Label>
                  <p className="text-gray-800">{proteinDetails?.chains || 'N/A'}</p>
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-500">Residues</Label>
                  <p className="text-gray-800">{proteinDetails?.residues || 'N/A'}</p>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Preparation Status Card */}
        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="text-xl font-semibold text-gray-800">Preparation Status</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoadingDetails ? (
              <div className="text-center py-4">
                <Loader2 className="h-6 w-6 animate-spin text-indigo-600 mx-auto" />
                <p className="text-sm text-gray-500 mt-2">Loading preparation status...</p>
              </div>
            ) : (
              <>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-gray-700">Water removal</span>
                    <Badge
                      variant={proteinDetails?.preparation_status_details?.remove_water === 'default' || 'outline'}
                      className={
                        proteinDetails?.preparation_status_details?.remove_water === 'completed'
                          ? 'bg-green-100 text-green-800'
                          : 'bg-gray-100 text-gray-600'
                      }
                    >
                      {proteinDetails?.preparation_status_details?.remove_water === 'completed' ? 'Complete' : 'Skipped' || 'N/A'}
                    </Badge>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-700">Hydrogen addition</span>
                    <Badge
                      variant={proteinDetails?.preparation_status_details?.add_hydrogens === 'completed' ? 'default' : 'secondary'}
                      className={
                        proteinDetails?.preparation_status_details?.add_hydrogens === 'completed'
                          ? 'bg-green-100 text-green-800'
                          : 'bg-gray-100 text-gray-600'
                      }
                    >
                      {proteinDetails?.preparation_status_details?.add_hydrogens === 'completed' ? 'Complete' : 'Skipped' || 'N/A'}
                    </Badge>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-700">Charge assignment</span>
                    <Badge
                      variant={proteinDetails?.preparation_status_details?.assign_charges === 'completed' ? 'default' : 'secondary'}
                      className={
                        proteinDetails?.preparation_status_details?.assign_charges === 'completed'
                          ? 'bg-green-100 text-green-800'
                          : 'bg-gray-100 text-gray-600'
                      }
                    >
                      {proteinDetails?.preparation_status_details?.assign_charges === 'completed' ? 'Complete' : 'Skipped' || 'N/A'}
                    </Badge>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-700">Optimization</span>
                    <Badge
                      variant={proteinDetails?.preparation_status_details?.optimize_side_chains === 'completed' ? 'default' : 'secondary'}
                      className={
                        proteinDetails?.preparation_status_details?.optimize_side_chains === 'completed'
                          ? 'bg-green-100 text-green-800'
                          : 'bg-gray-100 text-gray-600'
                      }
                    >
                      {proteinDetails?.preparation_status_details?.optimize_side_chains === 'completed' ? 'Complete' : 'Skipped' || 'N/A'}
                    </Badge>
                  </div>
                </div>
                <Button className="w-full mt-4 bg-green-600 hover:bg-green-700 text-white">
                  Ready for Docking
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default ProteinVisualization;
