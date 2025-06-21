import React, { useState, useEffect, useRef } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Loader2, Eye, Download, Palette, Image } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

export interface Viewer3DModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: any; // Allow any type for ligand/protein data
  type: 'protein' | 'ligand' | 'docked-complex';
  pocket?: any; // Optional pocket to visualize
}

const BACKGROUND_COLORS = [
  { label: 'Black', value: '#1a1a1a' },
  { label: 'White', value: '#ffffff' },
  { label: 'Grey', value: '#2d2d2d' },
  { label: 'Blue', value: '#0a2540' },
];

const REPRESENTATION_TYPES = {
  protein: [
    { label: 'Ribbon', value: 'ribbon' },
    { label: 'Cartoon', value: 'cartoon' },
    { label: 'Ball-and-Stick', value: 'ball+stick' },
    { label: 'Space-Filling', value: 'spacefill' },
    { label: 'Surface', value: 'surface' },
    { label: 'Line', value: 'line' },
    { label: 'Point', value: 'point' },
  ],
  ligand: [
    { label: 'Ball-and-Stick', value: 'ball+stick' },
    { label: 'Space-Filling', value: 'spacefill' },
    { label: 'Line', value: 'line' },
    { label: 'Point', value: 'point' },
  ],
  'docked-complex': [
    { label: 'Ball-and-Stick', value: 'ball+stick' },
    { label: 'Space-Filling', value: 'spacefill' },
    { label: 'Line', value: 'line' },
    { label: 'Point', value: 'point' },
    { label: 'Surface', value: 'surface' },
  ]
};

const COLOR_TYPES = {
  protein: [
    { label: 'Chain', value: 'chainid' },
    { label: 'Residue', value: 'residueindex' },
    { label: 'Element', value: 'element' },
    { label: 'Residue Type', value: 'resname' },
    { label: 'Uniform', value: 'uniform' },
    { label: 'Rainbow', value: 'rainbow' },
    { label: 'Temperature', value: 'temperature' },
  ],
  ligand: [
    { label: 'Element', value: 'element' },
    { label: 'Uniform', value: 'uniform' },
  ],
  'docked-complex': [
    { label: 'Element', value: 'element' },
    { label: 'Uniform', value: 'uniform' },
  ]
};

const MODAL_HEIGHT = '96vh';
const CONTROLS_HEIGHT = 56; // px, adjust if needed
const VIEWER_HEIGHT = `calc(${MODAL_HEIGHT} - 80px - ${CONTROLS_HEIGHT}px)`; // 80px for header

const Viewer3DModal: React.FC<Viewer3DModalProps & { type: 'protein' | 'ligand' | 'docked-complex' }> = ({
  isOpen,
  onClose,
  data,
  type,
  pocket
}) => {
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [visualizationData, setVisualizationData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [bgColor, setBgColor] = useState('#ffffff');
  const [proteinColor, setProteinColor] = useState('residueindex');
  const [representationType, setRepresentationType] = useState('ribbon');
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const createVisualization = async () => {
    if (!user) {
      setError('Authentication required');
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('auth_token');
      let endpoint = '';
      let body: any = { output_format: 'html' };
      if (type === 'docked-complex') {
        if (!data?.combinationId) throw new Error('No combinationId provided');
        endpoint = `/api/visualization/docked-complex/${data.combinationId}`;
      } else {
        if (!data?.id) throw new Error('No id provided');
        endpoint = `/api/visualization/${type}/${data.id}`;
        body.pocket = pocket || null;
      }
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(body)
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to create visualization');
      }
      const result = await response.json();
      setVisualizationData(result.visualization_data);
    } catch (err: any) {
      setError(err.message || 'Failed to create visualization');
    } finally {
      setIsLoading(false);
    }
  };

  const getTitle = () => {
    const name = data?.name || data?.id || 'Unknown';
    const typeLabel = type === 'protein' ? 'Protein' : type === 'ligand' ? 'Ligand' : 'Docked Complex';
    return `${typeLabel} Structure: ${name}`;
  };

  useEffect(() => {
    if (isOpen && data?.id) {
      createVisualization();
    }
  }, [isOpen, data?.id]);

  // Send color/background changes to iframe
  useEffect(() => {
    if (!iframeRef.current) return;
    iframeRef.current.contentWindow?.postMessage({
      type: 'ngl-set-bg',
      color: bgColor
    }, '*');
  }, [bgColor]);

  useEffect(() => {
    if (!iframeRef.current) return;
    iframeRef.current.contentWindow?.postMessage({
      type: 'ngl-set-protein-color',
      color: proteinColor
    }, '*');
  }, [proteinColor]);

  useEffect(() => {
    if (!iframeRef.current) return;
    iframeRef.current.contentWindow?.postMessage({
      type: 'ngl-set-representation',
      representation: representationType
    }, '*');
  }, [representationType]);

  // Download PNG/JPG from iframe
  const downloadImage = (format: 'png' | 'jpg') => {
    if (!iframeRef.current) return;
    iframeRef.current.contentWindow?.postMessage({
      type: 'ngl-download',
      format
    }, '*');
  };

  // Reset view and toggle surface functions
  const resetView = () => {
    if (!iframeRef.current) return;
    iframeRef.current.contentWindow?.postMessage({
      type: 'ngl-reset-view'
    }, '*');
  };

  const toggleSurface = () => {
    if (!iframeRef.current) return;
    iframeRef.current.contentWindow?.postMessage({
      type: 'ngl-toggle-surface'
    }, '*');
  };

  // Listen for image blob from iframe
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (event.data?.type === 'ngl-image') {
        // New: handle arrayBuffer and mime
        const { arrayBuffer, format, mime } = event.data;
        if (arrayBuffer && mime) {
          const blob = new Blob([arrayBuffer], { type: mime });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
          link.download = `${type}_${data.id}_visualization.${format}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }
    }
  };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [type, data?.id]);

  // In the render, use the correct options for the current type
  const repOptions = REPRESENTATION_TYPES[type] || REPRESENTATION_TYPES['protein'];
  const colorOptions = COLOR_TYPES[type] || COLOR_TYPES['protein'];

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent style={{ maxWidth: '1200px', width: '90vw', height: MODAL_HEIGHT, padding: 0 }}>
        <DialogHeader style={{ padding: 16 }}>
          <DialogTitle style={{ fontSize: 18, fontWeight: 600 }}>
            {getTitle()}
          </DialogTitle>
        </DialogHeader>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '0 16px 16px 16px', height: `calc(${MODAL_HEIGHT} - 64px)` }}>
          {/* Controls */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16, marginBottom: 8, height: CONTROLS_HEIGHT }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Palette style={{ width: 18, height: 18 }} />
              <span>Representation:</span>
              <select
                style={{ border: '1px solid #ccc', borderRadius: 4, padding: '4px 8px', background: 'inherit' }}
                value={representationType}
                onChange={e => setRepresentationType(e.target.value)}
              >
                {repOptions.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Palette style={{ width: 18, height: 18 }} />
              <span>Color:</span>
              <select
                style={{ border: '1px solid #ccc', borderRadius: 4, padding: '4px 8px', background: 'inherit' }}
                value={proteinColor}
                onChange={e => setProteinColor(e.target.value)}
              >
                {colorOptions.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Palette style={{ width: 18, height: 18 }} />
              <span>Background:</span>
              <select
                style={{ border: '1px solid #ccc', borderRadius: 4, padding: '4px 8px', background: 'inherit' }}
                value={bgColor}
                onChange={e => setBgColor(e.target.value)}
              >
                {BACKGROUND_COLORS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
              <button
                style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 12px', borderRadius: 4, background: '#6b7280', color: 'white', border: 'none', fontWeight: 500, cursor: 'pointer' }}
                onClick={resetView}
                title="Reset View"
              >
                ↺ Reset
              </button>
              <button
                style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 12px', borderRadius: 4, background: '#6b7280', color: 'white', border: 'none', fontWeight: 500, cursor: 'pointer' }}
                onClick={toggleSurface}
                title="Toggle Surface"
              >
                ⊙ Surface
              </button>
              <button
                style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 16px', borderRadius: 4, background: '#2563eb', color: 'white', border: 'none', fontWeight: 500, cursor: 'pointer' }}
                onClick={() => downloadImage('png')}
              >
                <Image style={{ width: 18, height: 18 }} /> PNG
              </button>
              <button
                style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 16px', borderRadius: 4, background: '#2563eb', color: 'white', border: 'none', fontWeight: 500, cursor: 'pointer' }}
                onClick={() => downloadImage('jpg')}
              >
                <Download style={{ width: 18, height: 18 }} /> JPG
              </button>
              {/* Zoom controls */}
              <button
                style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 10px', borderRadius: 4, background: '#e5e7eb', color: '#222', border: 'none', fontWeight: 600, cursor: 'pointer' }}
                title="Zoom In"
                onClick={() => {
                  if (iframeRef.current) iframeRef.current.contentWindow?.postMessage({ type: 'ngl-zoom', direction: 'in' }, '*');
                }}
              >
                +
              </button>
              <button
                style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 10px', borderRadius: 4, background: '#e5e7eb', color: '#222', border: 'none', fontWeight: 600, cursor: 'pointer' }}
                title="Zoom Out"
                onClick={() => {
                  if (iframeRef.current) iframeRef.current.contentWindow?.postMessage({ type: 'ngl-zoom', direction: 'out' }, '*');
                }}
              >
                -
              </button>
            </div>
          </div>
          {/* 3D Viewer */}
          <div style={{ width: '100%', height: VIEWER_HEIGHT, border: '1px solid #222', borderRadius: 8, overflow: 'hidden', background: '#111' }}>
            {isLoading && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                <div style={{ textAlign: 'center' }}>
                  <Loader2 style={{ width: 32, height: 32, margin: '0 auto 8px', animation: 'spin 1s linear infinite' }} />
                  <p>Generating 3D visualization...</p>
                </div>
              </div>
            )}
            {error && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                <div style={{ textAlign: 'center', color: '#dc2626' }}>
                  <Eye style={{ width: 32, height: 32, margin: '0 auto 8px' }} />
                  <p>Error: {error}</p>
                  <button 
                    style={{ marginTop: 8, padding: '8px 24px', background: '#2563eb', color: 'white', borderRadius: 4, border: 'none', cursor: 'pointer' }}
                    onClick={createVisualization}
                  >
                    Retry
                  </button>
                </div>
              </div>
            )}
            {visualizationData && !isLoading && !error && (
              <iframe
                ref={iframeRef}
                srcDoc={visualizationData.html_content}
                style={{ width: '100%', height: '100%', border: 0, background: 'transparent', pointerEvents: 'auto' }}
                title="3D Molecular Visualization"
                sandbox="allow-scripts allow-same-origin"
                tabIndex={0}
                allowFullScreen
              />
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default Viewer3DModal;