#!/usr/bin/env python3
"""
Molecular 3D Visualizer using NGL Viewer
Handles 3D visualization of proteins and ligands from database
"""

import os
import sys
import json
import logging
import tempfile
import pymysql
from pathlib import Path
from typing import Dict, Any, Optional, Tuple
import numpy as np
import traceback

# Scientific libraries
try:
    import rdkit
    from rdkit import Chem
    from rdkit.Chem import AllChem, Draw, rdMolDescriptors
    from rdkit.Chem.Draw import rdMolDraw2D
except ImportError:
    print("RDKit not available. Install with: conda install -c conda-forge rdkit")
    sys.exit(1)

try:
    from Bio import PDB
    from Bio.PDB import *
except ImportError:
    print("BioPython not available. Install with: pip install biopython")
    sys.exit(1)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='[%(asctime)s] %(levelname)s: %(message)s',
    datefmt='%Y-%m-%d %H:%M:%S'
)
logger = logging.getLogger(__name__)

class MolecularVisualizer:
    """3D Molecular Visualization using NGL Viewer"""
    
    def __init__(self):
        """Initialize the visualizer with MySQL database connection"""
        self.temp_dir = Path(tempfile.gettempdir()) / "molecular_visualizer"
        self.temp_dir.mkdir(exist_ok=True)
        
        # Database configuration (matching backend/config/database.js)
        self.db_config = {
            'host': os.getenv('DB_HOST', 'localhost'),
            'port': int(os.getenv('DB_PORT', 3306)),
            'user': os.getenv('DB_USER', 'root'),
            'password': os.getenv('DB_PASSWORD', 'newpass123'),
            'database': os.getenv('DB_NAME', 'moldock_pro'),
            'charset': 'utf8mb4',
            'cursorclass': pymysql.cursors.DictCursor
        }
        
    def get_db_connection(self):
        """Get MySQL database connection"""
        try:
            conn = pymysql.connect(**self.db_config)
            return conn
        except Exception as e:
            logger.error(f"Database connection failed: {e}")
            raise
    
    def get_ligand_data(self, ligand_id: str) -> Optional[Dict[str, Any]]:
        """Fetch ligand data from MySQL database"""
        try:
            conn = self.get_db_connection()
            cursor = conn.cursor()
            
            cursor.execute("""
                SELECT id, name, smiles_string, prepared_smiles, molecular_formula,
                       molecular_weight, logp, hbd, hba, rotatable_bonds, tpsa,
                       lipinski_compliant, preparation_status, prepared_pdbqt_path
                FROM ligands 
                WHERE id = %s
            """, (ligand_id,))
            
            row = cursor.fetchone()
            if row:
                return row
            return None
            
        except Exception as e:
            logger.error(f"Error fetching ligand data: {e}")
            return None
        finally:
            conn.close()
    
    def get_protein_data(self, protein_id: str) -> Optional[Dict[str, Any]]:
        """Fetch protein data from MySQL database"""
        try:
            conn = self.get_db_connection()
            cursor = conn.cursor()
            
            cursor.execute("""
                SELECT id, name, pdb_id, description, sequence, prepared_sequence,
                       preparation_status, pockets, prepared_pdb_path, prepared_pdbqt_path
                FROM proteins 
                WHERE id = %s
            """, (protein_id,))
            
            row = cursor.fetchone()
            if row:
                data = dict(row)
                # Parse pockets JSON if available
                if data.get('pockets'):
                    try:
                        data['pockets'] = json.loads(data['pockets'])
                    except:
                        data['pockets'] = []
                return data
            return None
            
        except Exception as e:
            logger.error(f"Error fetching protein data: {e}")
            return None
        finally:
            conn.close()
    
    def read_prepared_file(self, file_path: str) -> Optional[str]:
        """Read prepared file content"""
        try:
            if not file_path:
                return None
                
            # Convert relative path to absolute path
            if not os.path.isabs(file_path):
                # Assume relative to backend directory
                backend_dir = Path(__file__).parent.parent
                
                # Handle paths that start with '..' (old format)
                if file_path.startswith('..'):
                    # Remove the '..' and resolve from backend directory
                    clean_path = file_path.replace('..\\', '').replace('../', '')
                    file_path = backend_dir / clean_path
                else:
                    file_path = backend_dir / file_path
                
                # Handle any remaining '..' in the path by resolving it
                file_path = file_path.resolve()
            
            if os.path.exists(file_path):
                with open(file_path, 'r') as f:
                    return f.read()
            else:
                logger.warning(f"File not found: {file_path}")
                return None
                
        except Exception as e:
            logger.error(f"Error reading file {file_path}: {e}")
            return None
    
    def convert_decimals(self, obj):
        if isinstance(obj, dict):
            return {k: self.convert_decimals(v) for k, v in obj.items()}
        elif isinstance(obj, list):
            return [self.convert_decimals(v) for v in obj]
        elif type(obj).__name__ == 'Decimal':
            return float(obj)
        else:
            return obj

    def create_ligand_3d_visualization(self, ligand_id: str, output_format: str = 'html') -> Dict[str, Any]:
        """Create 3D visualization for ligand using NGL Viewer - returns HTML content directly"""
        logger.info(f"Creating 3D visualization for ligand {ligand_id}")
        try:
            ligand_data = self.get_ligand_data(ligand_id)
            if not ligand_data:
                raise ValueError(f"Ligand {ligand_id} not found in database")

            # Prefer prepared PDB if available
            pdb_path = ligand_data.get('prepared_pdb_path')
            pdb_content = None
            if pdb_path:
                # Convert relative path to absolute
                if not os.path.isabs(pdb_path):
                    backend_dir = Path(__file__).parent.parent
                    pdb_path = backend_dir / pdb_path
                    pdb_path = pdb_path.resolve()
                logger.info(f"Resolved prepared PDB path: {pdb_path}")
                if os.path.exists(pdb_path):
                    try:
                        with open(pdb_path, 'r') as f:
                            pdb_content = f.read()
                    except Exception as file_exc:
                        logger.error(f"Failed to read prepared PDB file: {file_exc}")
                        raise ValueError(f"Failed to read prepared PDB file: {file_exc}")
                else:
                    logger.error(f"Prepared PDB file does not exist: {pdb_path}")
                    raise ValueError(f"Prepared PDB file does not exist: {pdb_path}")

            if pdb_content:
                html_content = self._create_ngl_html_embedded(
                    pdb_content=pdb_content,
                    title=f"Ligand: {ligand_data['name']}",
                    molecule_type="ligand",
                    metadata={
                        'molecular_formula': ligand_data.get('molecular_formula'),
                        'molecular_weight': ligand_data.get('molecular_weight'),
                        'logp': ligand_data.get('logp'),
                        'hbd': ligand_data.get('hbd'),
                        'hba': ligand_data.get('hba'),
                        'rotatable_bonds': ligand_data.get('rotatable_bonds'),
                        'tpsa': ligand_data.get('tpsa'),
                        'lipinski_compliant': ligand_data.get('lipinski_compliant')
                    }
                )
                return {
                    'success': True,
                    'html_content': html_content,
                    'ligand_data': self.convert_decimals(ligand_data),
                    'prepared_file_content': pdb_content,
                    'metadata': self.convert_decimals({
                        'molecular_formula': ligand_data.get('molecular_formula'),
                        'molecular_weight': ligand_data.get('molecular_weight'),
                        'logp': ligand_data.get('logp'),
                        'hbd': ligand_data.get('hbd'),
                        'hba': ligand_data.get('hba'),
                        'rotatable_bonds': ligand_data.get('rotatable_bonds'),
                        'tpsa': ligand_data.get('tpsa'),
                        'lipinski_compliant': ligand_data.get('lipinski_compliant')
                    })
                }

            # Else, use SMILES
            prepared_smiles = ligand_data.get('prepared_smiles')
            if prepared_smiles and '\t' in prepared_smiles:
                smiles = prepared_smiles.split('\t')[0]
            else:
                smiles = prepared_smiles or ligand_data.get('smiles_string')
            if not smiles:
                raise ValueError(f"No SMILES string available for ligand {ligand_id}")
            mol = Chem.MolFromSmiles(smiles)
            if not mol:
                raise ValueError(f"Invalid SMILES string: {smiles}")
            mol = Chem.AddHs(mol)
            try:
                AllChem.EmbedMolecule(mol, randomSeed=42)
                AllChem.MMFFOptimizeMolecule(mol)
            except Exception as e:
                raise ValueError(f"3D conformer generation failed: {e}")
            pdb_content = Chem.MolToPDBBlock(mol)
            html_content = self._create_ngl_html_embedded(
                pdb_content=pdb_content,
                title=f"Ligand: {ligand_data['name']}",
                molecule_type="ligand",
                metadata={
                    'num_atoms': mol.GetNumAtoms(),
                    'num_bonds': mol.GetNumBonds(),
                    'molecular_formula': ligand_data.get('molecular_formula'),
                    'molecular_weight': ligand_data.get('molecular_weight'),
                    'logp': ligand_data.get('logp'),
                    'hbd': ligand_data.get('hbd'),
                    'hba': ligand_data.get('hba'),
                    'rotatable_bonds': ligand_data.get('rotatable_bonds'),
                    'tpsa': ligand_data.get('tpsa'),
                    'lipinski_compliant': ligand_data.get('lipinski_compliant')
                }
            )
            return {
                'success': True,
                'html_content': html_content,
                'ligand_data': self.convert_decimals(ligand_data),
                'prepared_file_content': pdb_content,
                'metadata': self.convert_decimals({
                    'num_atoms': mol.GetNumAtoms(),
                    'num_bonds': mol.GetNumBonds(),
                    'molecular_formula': ligand_data.get('molecular_formula'),
                    'molecular_weight': ligand_data.get('molecular_weight'),
                    'logp': ligand_data.get('logp'),
                    'hbd': ligand_data.get('hbd'),
                    'hba': ligand_data.get('hba'),
                    'rotatable_bonds': ligand_data.get('rotatable_bonds'),
                    'tpsa': ligand_data.get('tpsa'),
                    'lipinski_compliant': ligand_data.get('lipinski_compliant')
                })
            }
        except Exception as e:
            tb = traceback.format_exc()
            logger.error(f"Exception in create_ligand_3d_visualization: {e}\n{tb}")
            # Fallback: try to generate 2D depiction if 3D fails
            try:
                from rdkit.Chem import Draw
                prepared_smiles = ligand_data.get('prepared_smiles')
                if prepared_smiles and '\t' in prepared_smiles:
                    smiles = prepared_smiles.split('\t')[0]
                else:
                    smiles = prepared_smiles or ligand_data.get('smiles_string')
                mol2d = Chem.MolFromSmiles(smiles) if smiles else None
                if mol2d:
                    img = Draw.MolToImage(mol2d, size=(300, 300))
                    import io, base64
                    buf = io.BytesIO()
                    img.save(buf, format='PNG')
                    data_uri = 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode('utf-8')
                    return {
                        'success': False,
                        'error': str(e),
                        'details': '3D visualization failed, but 2D depiction is available.',
                        'traceback': tb,
                        'ligand_2d_png': data_uri
                    }
            except Exception as e2:
                tb2 = traceback.format_exc()
                return {
                    'success': False,
                    'error': str(e),
                    'details': f'3D and 2D visualization failed: {e2}',
                    'traceback': tb + '\n' + tb2
                }
    
    def create_protein_3d_visualization(self, protein_id: str, output_format: str = 'html') -> Dict[str, Any]:
        """Create 3D visualization for protein using NGL Viewer - returns HTML content directly"""
        logger.info(f"Creating 3D visualization for protein {protein_id}")
        
        # Get protein data from MySQL
        protein_data = self.get_protein_data(protein_id)
        if not protein_data:
            raise ValueError(f"Protein {protein_id} not found in database")
        
        # Try to get prepared structure from prepared_sequence first, then prepared_pdb_path
        prepared_structure = None
        
        if protein_data.get('prepared_sequence'):
            prepared_structure = protein_data['prepared_sequence']
        elif protein_data.get('prepared_pdb_path'):
            prepared_structure = self.read_prepared_file(protein_data['prepared_pdb_path'])
        
        if not prepared_structure:
            raise ValueError(f"No prepared structure available for protein {protein_id}")
        
        # Parse pocket from environment if present
        pocket = None
        pocket_json = os.environ.get('POCKET_JSON')
        if pocket_json:
            try:
                pocket = json.loads(pocket_json)
                logger.info(f"Parsed pocket data: {pocket}")
            except Exception as e:
                logger.warning(f"Failed to parse POCKET_JSON: {e}")
                pocket = None
        
        # Parse PDB structure to get metadata
        parser = PDB.PDBParser(QUIET=True)
        try:
            # Create temporary string buffer for BioPython
            from io import StringIO
            pdb_buffer = StringIO(prepared_structure)
            structure = parser.get_structure(protein_data['name'], pdb_buffer)
            
            # Count atoms and residues
            num_atoms = 0
            num_residues = 0
            chains = set()
            
            for model in structure:
                for chain in model:
                    chains.add(chain.get_id())
                    for residue in chain:
                        num_residues += 1
                        for atom in residue:
                            num_atoms += 1
            
        except Exception as e:
            logger.error(f"Error parsing PDB structure: {e}")
            # Use default values if parsing fails
            num_atoms = 0
            num_residues = 0
            chains = []
        
        # Create NGL Viewer HTML with embedded PDB data and pocket highlight
        html_content = self._create_ngl_html_embedded(
            pdb_content=prepared_structure,
            title=f"Protein: {protein_data['name']}",
            molecule_type="protein",
            pockets=protein_data.get('pockets', []),
            metadata={
                'num_atoms': num_atoms,
                'num_residues': num_residues,
                'chains': list(chains),
                'prepared_file_path': protein_data.get('prepared_pdb_path')
            },
            highlight_pocket=pocket
        )
        
        return {
            'success': True,
            'html_content': html_content,
            'protein_data': protein_data,
            'prepared_structure': prepared_structure,
            'metadata': {
                'num_atoms': num_atoms,
                'num_residues': num_residues,
                'chains': list(chains),
                'prepared_file_path': protein_data.get('prepared_pdb_path')
            }
        }
    
    def _create_ngl_html_embedded(self, pdb_content: str, title: str, molecule_type: str, 
                                 pockets: list = None, metadata: dict = None, highlight_pocket: dict = None) -> str:
        """Create minimal NGL Viewer HTML content - clean 3D view only, with postMessage controls
        Supports all valid NGL representations and color schemes for protein, ligand, and docked-complex."""
        html_template = """
<!DOCTYPE html>
<html lang=\"en\">
<head>
    <meta charset=\"UTF-8\">
    <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">
    <title>{title}</title>
    <script src=\"https://unpkg.com/ngl@0.10.4/dist/ngl.js\"></script>
    <style>
        html, body {{ height: 100%; margin: 0; padding: 0; background: #fff; overflow: hidden; }}
        #viewport {{ width: 100vw; height: 100vh; position: relative; overflow: hidden; }}
        .loading {{ position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); color: #222; font-size: 14px; z-index: 1001; }}
        .spinner {{ border: 2px solid #374151; border-top: 2px solid #3b82f6; border-radius: 50%; width: 20px; height: 20px; animation: spin 1s linear infinite; margin: 0 auto 10px; }}
        @keyframes spin {{ 0% {{ transform: rotate(0deg); }} 100% {{ transform: rotate(360deg); }} }}
    </style>
</head>
<body>
    <div id=\"viewport\"></div>
    <div id=\"loading\" class=\"loading\"><div class=\"spinner\"></div>Loading structure...</div>
    <script>
        // Mouse: Left=Rotate, Right=Pan, Scroll=Zoom (NGL default)
        let stage, structureComponent;
        let currentRepresentation = 'ball+stick';
        let currentColor = 'element';
        document.addEventListener('DOMContentLoaded', function() {{
            stage = new NGL.Stage('viewport');
            stage.setParameters({{ backgroundColor: '#ffffff' }});
            const pdbBlob = new Blob([`{pdb_content}`], {{ type: 'text/plain' }});
            stage.loadFile(pdbBlob, {{ ext: 'pdb' }}).then(function(component) {{
                structureComponent = component;
                addRepresentation(currentRepresentation, currentColor);
                stage.autoView();
                document.getElementById('loading').style.display = 'none';
            }}).catch(function(error) {{
                console.error('Error loading structure:', error);
                document.getElementById('loading').innerHTML = 'Error loading structure';
            }});
        }});
        // Add or update representation and color
        function addRepresentation(type, color) {{
            if (!structureComponent) return;
            structureComponent.reprList.slice().forEach(r => structureComponent.removeRepresentation(r));
            let params = {{ opacity: 1.0 }};
            // Handle color
            if (['ball+stick','spacefill','line','point','surface','cartoon','ribbon'].includes(type)) {{
                params.color = color;
            }} else if (color === 'uniform') {{
                params.color = 'uniform';
                params.colorValue = 0x1976d2; // blue
            }} else {{
                params.color = color;
            }}
            // Handle representation-specific params
            switch(type) {{
                case 'ball+stick':
                    params.radius = 0.18;
                    params.multipleBond = true;
                    params.radiusType = 'vdw';
                    break;
                case 'spacefill':
                    params.radius = 'vdw';
                    params.scale = 1.0;
                    break;
                case 'line':
                    params.linewidth = 1;
                    break;
                case 'point':
                    params.size = 2;
                    break;
                case 'surface':
                    params.opacity = 0.7;
                    break;
                case 'cartoon':
                case 'ribbon':
                    // No extra params
                    break;
            }}
            structureComponent.addRepresentation(type, params);
        }}
        function updateRepresentation() {{
            addRepresentation(currentRepresentation, currentColor);
        }}
        window.addEventListener('resize', function() {{ if (stage) stage.handleResize(); }});
        window.addEventListener('message', function(event) {{
            const msg = event.data;
            if (!msg || typeof msg !== 'object') return;
            if (msg.type === 'ngl-set-bg' && stage) {{
                stage.setParameters({{ backgroundColor: msg.color }});
            }}
            if (msg.type === 'ngl-set-protein-color' && structureComponent) {{
                currentColor = msg.color;
                updateRepresentation();
            }}
            if (msg.type === 'ngl-set-representation' && structureComponent) {{
                // Accept all valid NGL representations
                if (['ball+stick','spacefill','line','point','surface','cartoon','ribbon'].includes(msg.representation)) {{
                    currentRepresentation = msg.representation;
                    updateRepresentation();
                }}
            }}
            if (msg.type === 'ngl-download' && stage) {{
                const ext = msg.format === 'jpg' ? 'image/jpeg' : 'image/png';
                stage.makeImage({{ factor: 2, antialias: true, trim: true, type: ext }}).then(function(blob) {{
                    const reader = new FileReader();
                    reader.onload = function() {{
                        const arrayBuffer = reader.result;
                        if (window.parent !== window) {{
                            window.parent.postMessage({{ type: 'ngl-image', arrayBuffer, format: msg.format, mime: ext }}, '*');
                        }} else {{
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = 'ligand_structure.' + msg.format;
                            a.click();
                            URL.revokeObjectURL(url);
                        }}
                    }};
                    reader.readAsArrayBuffer(blob);
                }});
            }}
            if (msg.type === 'ngl-zoom' && stage) {{
                const cam = stage.viewer.camera;
                if (msg.direction === 'in') {{
                    cam.zoom *= 1.2;
                }} else if (msg.direction === 'out') {{
                    cam.zoom /= 1.2;
                }}
                cam.updateProjectionMatrix();
                stage.viewer.requestRender();
            }}
        }});
    </script>
</body>
</html>
        """
        # Insert JS for pocket highlighting if highlight_pocket is provided
        highlight_pocket_js = ""
        if highlight_pocket and isinstance(highlight_pocket, dict):
            # Highlight pocket residues on surface
            if 'residues' in highlight_pocket and isinstance(highlight_pocket['residues'], list) and len(highlight_pocket['residues']) > 0:
                # Convert 'A_134' to ':134:A' for NGL selection
                ngl_residues = []
                for r in highlight_pocket['residues']:
                    if isinstance(r, str) and '_' in r:
                        chain, resnum = r.split('_', 1)
                        ngl_residues.append(f":{resnum}:{chain}")
                    else:
                        ngl_residues.append(str(r))
                residue_sel = ' or '.join(ngl_residues)
                highlight_pocket_js += f"""
                // Highlight pocket surface by residues
                structureComponent.addRepresentation('surface', {{
                    sele: '{residue_sel}',
                    color: 'element',
                    opacity: 0.9,
                    colorValue: 0xFFD700, // gold/yellow
                    useWorker: false
                }});
                """
            # Add mesh/wireframe at center
            if 'center' in highlight_pocket:
                center = highlight_pocket['center']
                if isinstance(center, dict) and all(k in center for k in ['x', 'y', 'z']):
                    x, y, z = center['x'], center['y'], center['z']
                elif isinstance(center, (list, tuple)) and len(center) == 3:
                    x, y, z = center
                else:
                    x, y, z = None, None, None
                if x is not None:
                    highlight_pocket_js += f"""
                    // Pocket mesh/wireframe at center
                    var meshShape = new NGL.Shape('pocket_mesh');
                    meshShape.addSphere([{x}, {y}, {z}], [1, 1, 0], 2.5); // yellow mesh
                    var meshComp = stage.addComponentFromObject(meshShape);
                    meshComp.addRepresentation('buffer', {{ wireframe: true, opacity: 0.7 }});
                    // Magenta sphere for center
                    var shape = new NGL.Shape('pocket_center');
                    shape.addSphere([{x}, {y}, {z}], [1.5, 0, 1.5], 2.0);
                    var shapeComp = stage.addComponentFromObject(shape);
                    shapeComp.addRepresentation('buffer');
                    """
            # Add cavity-filling dots if points are provided
            if 'points' in highlight_pocket and isinstance(highlight_pocket['points'], list) and len(highlight_pocket['points']) > 0:
                highlight_pocket_js += "\n// Cavity-filling dots for pocket\nvar dotShape = new NGL.Shape('pocket_dots');\n"
                for pt in highlight_pocket['points']:
                    if isinstance(pt, (list, tuple)) and len(pt) == 3:
                        highlight_pocket_js += f"dotShape.addSphere([{pt[0]}, {pt[1]}, {pt[2]}], [0, 0.7, 1], 0.7);\n"
                highlight_pocket_js += "var dotComp = stage.addComponentFromObject(dotShape);\ndotComp.addRepresentation('buffer');\n"
        return html_template.format(
            title=title,
            pdb_content=pdb_content,
            highlight_pocket_js=highlight_pocket_js
        )

def main():
    """Command line interface"""
    import argparse
    
    parser = argparse.ArgumentParser(description='Molecular 3D Visualizer')
    parser.add_argument('--type', choices=['ligand', 'protein'], required=True,
                       help='Type of molecule to visualize')
    parser.add_argument('--id', required=True, help='Database ID of the molecule')
    parser.add_argument('--output', default='html', choices=['html', 'png', 'jpg', 'svg'],
                       help='Output format')
    
    args = parser.parse_args()
    
    visualizer = MolecularVisualizer()
    
    try:
        if args.type == 'ligand':
            result = visualizer.create_ligand_3d_visualization(args.id, args.output)
        else:
            result = visualizer.create_protein_3d_visualization(args.id, args.output)
        
        # Output JSON directly to stdout for backend consumption
        print(json.dumps(result))
        
    except Exception as e:
        error_result = {
            'success': False,
            'error': str(e)
        }
        print(json.dumps(error_result))
        sys.exit(1)

if __name__ == "__main__":
    main() 