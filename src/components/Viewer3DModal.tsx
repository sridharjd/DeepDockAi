import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Loader2, Eye } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

export interface Viewer3DModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: any; // Allow any type for ligand/protein data
  type: 'protein' | 'ligand' | 'docked-complex';
  pocket?: any; // Optional pocket to visualize
}

const MODAL_HEIGHT = '96vh';

const Viewer3DModal: React.FC<Viewer3DModalProps> = ({
  isOpen,
  onClose,
  data,
  type,
  pocket
}) => {
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [streamlitUrl, setStreamlitUrl] = useState<string | null>(null);

  const createVisualization = async () => {
    if (!user) {
      setError('Authentication required');
      return;
    }
    setIsLoading(true);
    setError(null);
    setStreamlitUrl(null);
    try {
      console.debug('[Viewer3DModal] createVisualization called with:', { data, type, pocket });
      const token = localStorage.getItem('auth_token');
      let endpoint = '';
      let body: any = {};
      if (type === 'docked-complex') {
        if (!data?.combinationId) throw new Error('No combinationId provided');
        endpoint = `/api/visualization/docked-complex/${data.combinationId}`;
      } else {
        if (!data?.id) throw new Error('No id provided');
        endpoint = `/api/visualization/${type}/${data.id}`;
        body.pocket = pocket || null;
      }
      console.debug('[Viewer3DModal] Fetching:', endpoint, 'with body:', body);
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(body)
      });
      if (!response.ok) {
        let errorData = {};
        try { errorData = await response.json(); } catch {}
        console.error('[Viewer3DModal] Backend error response:', errorData);
        throw new Error(errorData['error'] || 'Failed to create visualization');
      }
      const result = await response.json();
      console.debug('[Viewer3DModal] Backend response:', result);
      if (result.url) {
        setStreamlitUrl(result.url);
        console.debug('[Viewer3DModal] Set streamlitUrl:', result.url);
      } else {
        throw new Error('No visualization URL returned');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to create visualization');
      console.error('[Viewer3DModal] Visualization error:', err);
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
    const key = type === 'docked-complex' ? data?.combinationId : data?.id;
    if (isOpen && key) {
      createVisualization();
    } else {
      setStreamlitUrl(null);
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, type, data?.id, data?.combinationId]);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent style={{ maxWidth: '1800px', width: '90vw', height: MODAL_HEIGHT, padding: 0 }}>
        <DialogHeader style={{ padding: 16 }}>
          <DialogTitle style={{ fontSize: 18, fontWeight: 600 }}>
            {getTitle()}
          </DialogTitle>
        </DialogHeader>
        <div style={{ width: '100%', height: `calc(${MODAL_HEIGHT} - 64px)`, borderRadius: 8, overflow: 'hidden', background: '#111', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {isLoading && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', width: '100%' }}>
              <div style={{ textAlign: 'center' }}>
                <Loader2 style={{ width: 32, height: 32, margin: '0 auto 8px', animation: 'spin 1s linear infinite' }} />
                <p>Opening 3D visualization...</p>
              </div>
            </div>
          )}
          {error && !isLoading && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', width: '100%' }}>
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
          {streamlitUrl && !isLoading && !error && (
            <iframe
              src={streamlitUrl}
              style={{ width: '100%', height: '100%', border: 0, background: 'transparent', pointerEvents: 'auto' }}
              title="3D Molecular Visualization"
              allowFullScreen
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default Viewer3DModal;