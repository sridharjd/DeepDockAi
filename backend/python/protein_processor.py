
#!/usr/bin/env python3
"""
Protein processing module using OpenBabel and PyMOL
Handles PDB processing, structure preparation, and validation
"""

import sys
import json
import os
import subprocess
import tempfile
import argparse
from Bio import PDB
from Bio.PDB import PDBIO, Select

class ChainSelect(Select):
    """Select specific chains from PDB structure"""
    def __init__(self, chain_ids):
        self.chain_ids = chain_ids if chain_ids else []
    
    def accept_chain(self, chain):
        return not self.chain_ids or chain.get_id() in self.chain_ids

def analyze_pdb_structure(pdb_file):
    """Analyze PDB structure and extract information"""
    try:
        parser = PDB.PDBParser(QUIET=True)
        structure = parser.get_structure('protein', pdb_file)
        
        analysis = {
            'num_models': len(list(structure.get_models())),
            'chains': [],
            'residue_count': 0,
            'atom_count': 0,
            'missing_residues': [],
            'hetero_atoms': []
        }
        
        for model in structure:
            for chain in model:
                chain_info = {
                    'id': chain.get_id(),
                    'residues': len(list(chain.get_residues())),
                    'atoms': len(list(chain.get_atoms()))
                }
                analysis['chains'].append(chain_info)
                analysis['residue_count'] += chain_info['residues']
                analysis['atom_count'] += chain_info['atoms']
                
                # Check for hetero atoms (ligands, water, etc.)
                for residue in chain:
                    if residue.get_id()[0] != ' ':  # Hetero residue
                        analysis['hetero_atoms'].append({
                            'chain': chain.get_id(),
                            'name': residue.get_resname(),
                            'id': residue.get_id()
                        })
        
        return analysis
        
    except Exception as e:
        raise Exception(f"PDB analysis failed: {str(e)}")

def prepare_with_openbabel(input_file, output_file, settings, selected_chains=None):
    """Prepare protein using OpenBabel"""
    try:
        # First, filter chains if needed
        temp_file = input_file
        if selected_chains:
            temp_file = filter_chains(input_file, selected_chains)
        
        # Build OpenBabel command
        cmd = ['obabel', temp_file, '-O', output_file]
        
        if settings.get('remove_water', False):
            cmd.extend(['-d'])  # Delete waters
        
        if settings.get('remove_heteroatoms', False):
            cmd.extend(['--delete', 'het'])
        
        if settings.get('add_hydrogens', False):
            cmd.append('-h')
        
        if settings.get('assign_charges', False):
            cmd.extend(['--partialcharge', 'gasteiger'])
            if settings.get('ph'):
                cmd.extend(['-p', str(settings['ph'])])
        
        # Set output format (usually PDBQT for docking)
        output_format = settings.get('output_format', 'pdbqt').lower()
        if output_format == 'pdbqt':
            cmd.append('-xr')  # Rigid molecule for PDBQT
        
        # Execute command
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
        
        if result.returncode != 0:
            raise Exception(f"OpenBabel failed: {result.stderr}")
        
        # Check if output file was created
        if not os.path.exists(output_file) or os.path.getsize(output_file) == 0:
            raise Exception("OpenBabel produced empty output")
        
        # Clean up temporary file if created
        if temp_file != input_file:
            os.unlink(temp_file)
        
        return {
            'output_file': output_file,
            'warnings': result.stderr if 'Warning' in result.stderr else '',
            'stdout': result.stdout
        }
        
    except subprocess.TimeoutExpired:
        raise Exception("OpenBabel processing timeout")
    except Exception as e:
        raise Exception(f"OpenBabel preparation failed: {str(e)}")

def filter_chains(pdb_file, selected_chains):
    """Filter PDB file to include only selected chains"""
    try:
        parser = PDB.PDBParser(QUIET=True)
        structure = parser.get_structure('protein', pdb_file)
        
        # Create temporary output file
        temp_file = tempfile.mktemp(suffix='.pdb')
        
        # Save filtered structure
        io = PDBIO()
        io.set_structure(structure)
        io.save(temp_file, ChainSelect(selected_chains))
        
        return temp_file
        
    except Exception as e:
        raise Exception(f"Chain filtering failed: {str(e)}")

def validate_protein_structure(pdb_file):
    """Validate protein structure"""
    try:
        # Use OpenBabel to validate
        cmd = ['obabel', pdb_file, '-O', '/dev/null', '--errorlevel', '2']
        result = subprocess.run(cmd, capture_output=True, text=True)
        
        validation = {
            'is_valid': result.returncode == 0,
            'errors': [],
            'warnings': []
        }
        
        if result.stderr:
            lines = result.stderr.split('\n')
            for line in lines:
                if 'Error' in line:
                    validation['errors'].append(line.strip())
                elif 'Warning' in line:
                    validation['warnings'].append(line.strip())
        
        return validation
        
    except Exception as e:
        return {
            'is_valid': False,
            'errors': [f"Validation failed: {str(e)}"],
            'warnings': []
        }

def process_protein(protein_data, preparation_settings):
    """Main function to process a protein"""
    try:
        protein_id = protein_data.get('id')
        input_file = protein_data.get('structure_file_path')
        selected_chains = protein_data.get('selected_chains', [])
        
        if not input_file or not os.path.exists(input_file):
            raise ValueError("Input PDB file not found")
        
        # Analyze structure
        analysis = analyze_pdb_structure(input_file)
        
        # Validate structure
        validation = validate_protein_structure(input_file)
        
        if not validation['is_valid'] and validation['errors']:
            raise Exception(f"Invalid protein structure: {'; '.join(validation['errors'])}")
        
        # If only analyzing, return early
        if preparation_settings.get('analyze_only', False):
            return {
                'status': 'success',
                'analysis': analysis,
                'validation': validation,
                'warnings': '; '.join(validation['warnings'])
            }
        
        # Prepare output file
        output_format = preparation_settings.get('output_format', 'pdbqt').lower()
        temp_dir = tempfile.mkdtemp()
        output_file = os.path.join(temp_dir, f'{protein_id}_prepared.{output_format}')
        
        # Prepare with OpenBabel
        prep_result = prepare_with_openbabel(input_file, output_file, preparation_settings, selected_chains)
        
        # Copy to final location
        final_output_dir = os.path.join(os.path.dirname(__file__), '..', 'prepared')
        os.makedirs(final_output_dir, exist_ok=True)
        final_output_name = f'{protein_id}_prepared.{output_format}'
        final_output_path = os.path.join(final_output_dir, final_output_name)
        
        # Copy the prepared file
        import shutil
        shutil.copy2(output_file, final_output_path)
        
        # Clean up temporary files
        shutil.rmtree(temp_dir)
        
        return {
            'status': 'success',
            'outputFile': final_output_path,
            'analysis': analysis,
            'validation': validation,
            'warnings': prep_result.get('warnings', '') + '; ' + '; '.join(validation['warnings'])
        }
        
    except Exception as e:
        return {
            'status': 'error',
            'error': str(e),
            'analysis': {},
            'validation': {'is_valid': False, 'errors': [str(e)], 'warnings': []}
        }

def main():
    """Main entry point for command line usage"""
    parser = argparse.ArgumentParser(description='Process proteins with OpenBabel and BioPython')
    parser.add_argument('--protein', type=str, help='Protein data as JSON string')
    parser.add_argument('--settings', type=str, help='Preparation settings as JSON string')
    
    args = parser.parse_args()
    
    try:
        protein_data = json.loads(args.protein) if args.protein else {}
        preparation_settings = json.loads(args.settings) if args.settings else {}
        
        result = process_protein(protein_data, preparation_settings)
        print(json.dumps(result))
        
    except Exception as e:
        error_result = {
            'status': 'error',
            'error': str(e),
            'analysis': {},
            'validation': {'is_valid': False, 'errors': [str(e)], 'warnings': []}
        }
        print(json.dumps(error_result))
        sys.exit(1)

if __name__ == '__main__':
    main()
