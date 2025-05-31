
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
import traceback
from Bio import PDB
from Bio.PDB import PDBIO, Select

class ChainSelect(Select):
    """Select specific chains from PDB structure"""
    def __init__(self, chain_ids):
        self.chain_ids = chain_ids if chain_ids else []
    
    def accept_chain(self, chain):
        return not self.chain_ids or chain.get_id() in self.chain_ids

def check_openbabel():
    """Check if OpenBabel is available"""
    try:
        possible_paths = [
            'obabel',
            'C:\\Program Files\\OpenBabel-3.1.1\\obabel.exe',
            'C:\\Program Files\\OpenBabel-3.1.1\\bin\\obabel.exe',
            'C:\\Program Files (x86)\\OpenBabel-3.1.1\\bin\\obabel.exe',
            'C:\\OpenBabel-3.1.1\\bin\\obabel.exe'
        ]
        
        for path in possible_paths:
            try:
                result = subprocess.run([path, '-V'], capture_output=True, text=True)
                if result.returncode == 0:
                    return path
            except:
                continue
        
        return False
    except Exception as e:
        return False

def create_pdb_from_sequence(sequence, output_file):
    """Create a basic PDB structure from FASTA sequence"""
    try:
        # This is a simplified approach - in production you might want to use
        # structure prediction tools like AlphaFold or homology modeling
        
        # Remove header lines and clean sequence
        lines = sequence.strip().split('\n')
        clean_sequence = ''
        for line in lines:
            if not line.startswith('>'):
                clean_sequence += line.strip()
        
        # Create a basic extended chain structure
        with open(output_file, 'w') as f:
            f.write("HEADER    PROTEIN                                 00-XXX-00   XXXX\n")
            f.write("TITLE     PROTEIN FROM SEQUENCE\n")
            
            atom_num = 1
            residue_num = 1
            
            # Standard amino acid codes
            aa_to_three = {
                'A': 'ALA', 'R': 'ARG', 'N': 'ASN', 'D': 'ASP', 'C': 'CYS',
                'Q': 'GLN', 'E': 'GLU', 'G': 'GLY', 'H': 'HIS', 'I': 'ILE',
                'L': 'LEU', 'K': 'LYS', 'M': 'MET', 'F': 'PHE', 'P': 'PRO',
                'S': 'SER', 'T': 'THR', 'W': 'TRP', 'Y': 'TYR', 'V': 'VAL'
            }
            
            x, y, z = 0.0, 0.0, 0.0
            
            for i, aa in enumerate(clean_sequence):
                if aa.upper() in aa_to_three:
                    res_name = aa_to_three[aa.upper()]
                    
                    # CA atom (simplified backbone)
                    f.write(f"ATOM  {atom_num:5d}  CA  {res_name} A{residue_num:4d}    {x:8.3f}{y:8.3f}{z:8.3f}  1.00 20.00           C\n")
                    atom_num += 1
                    residue_num += 1
                    
                    # Move to next position (simplified extended chain)
                    x += 3.8
            
            f.write("END\n")
        
        return output_file
        
    except Exception as e:
        raise Exception(f"Failed to create PDB from sequence: {str(e)}")

def analyze_pdb_structure(pdb_file):
    """Analyze PDB structure and extract information"""
    try:
        # For files that might not be valid PDB format, do basic analysis
        with open(pdb_file, 'r') as f:
            content = f.read()
        
        lines = content.split('\n')
        atom_count = len([line for line in lines if line.startswith('ATOM')])
        
        analysis = {
            'num_models': 1,
            'chains': [{'id': 'A', 'residues': atom_count, 'atoms': atom_count}],
            'residue_count': atom_count,
            'atom_count': atom_count,
            'missing_residues': [],
            'hetero_atoms': []
        }
        
        return analysis
        
    except Exception as e:
        # Return basic analysis if parsing fails
        return {
            'num_models': 1,
            'chains': [{'id': 'A', 'residues': 0, 'atoms': 0}],
            'residue_count': 0,
            'atom_count': 0,
            'missing_residues': [],
            'hetero_atoms': []
        }

def prepare_with_openbabel(input_file, output_file, settings):
    """Prepare protein using OpenBabel"""
    try:
        obabel_path = check_openbabel()
        if not obabel_path:
            raise Exception("OpenBabel is not installed or not in PATH")
        
        # Build OpenBabel command
        cmd = [obabel_path, input_file, '-O', output_file]
        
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
        
        # Set output format
        output_format = settings.get('output_format', 'pdbqt').lower()
        if output_format == 'pdbqt':
            cmd.append('-xr')  # Rigid molecule for PDBQT
        
        print(f"Executing OpenBabel command: {' '.join(cmd)}", file=sys.stderr)
        
        # Execute command
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
        
        if result.returncode != 0:
            raise Exception(f"OpenBabel failed: {result.stderr}")
        
        # Check if output file was created
        if not os.path.exists(output_file) or os.path.getsize(output_file) == 0:
            raise Exception("OpenBabel produced empty output")
        
        # Read the output content
        with open(output_file, 'r') as f:
            content = f.read()
        
        return {
            'pdbqt_content': content,
            'warnings': result.stderr if 'Warning' in result.stderr else '',
            'stdout': result.stdout
        }
        
    except subprocess.TimeoutExpired:
        raise Exception("OpenBabel processing timeout")
    except Exception as e:
        raise Exception(f"OpenBabel preparation failed: {str(e)}")

def validate_protein_structure(pdb_file):
    """Validate protein structure"""
    try:
        # Basic validation - check if file exists and has content
        if not os.path.exists(pdb_file):
            return {
                'is_valid': False,
                'errors': ['File does not exist'],
                'warnings': []
            }
        
        with open(pdb_file, 'r') as f:
            content = f.read().strip()
        
        if not content:
            return {
                'is_valid': False,
                'errors': ['File is empty'],
                'warnings': []
            }
        
        # Check for basic PDB format
        lines = content.split('\n')
        has_atoms = any(line.startswith('ATOM') for line in lines)
        
        validation = {
            'is_valid': has_atoms,
            'errors': [] if has_atoms else ['No ATOM records found'],
            'warnings': []
        }
        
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
        sequence = protein_data.get('sequence', '')
        pdb_id = protein_data.get('pdb_id')
        
        if not sequence:
            raise ValueError("No sequence data provided")
        
        # Create temporary directory
        temp_dir = tempfile.mkdtemp()
        input_file = os.path.join(temp_dir, f'{protein_id}_input.pdb')
        
        # Handle different input types
        if sequence.startswith('HEADER') or sequence.startswith('ATOM'):
            # PDB/PDBQT content
            with open(input_file, 'w') as f:
                f.write(sequence)
        else:
            # FASTA sequence - create basic PDB structure
            create_pdb_from_sequence(sequence, input_file)
        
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
        output_file = os.path.join(temp_dir, f'{protein_id}_prepared.{output_format}')
        
        # Prepare with OpenBabel
        prep_result = prepare_with_openbabel(input_file, output_file, preparation_settings)
        
        # Clean up temporary files
        import shutil
        shutil.rmtree(temp_dir)
        
        return {
            'status': 'success',
            'pdbqt_content': prep_result['pdbqt_content'],
            'analysis': analysis,
            'validation': validation,
            'warnings': prep_result.get('warnings', '') + '; ' + '; '.join(validation['warnings'])
        }
        
    except Exception as e:
        print(f"Error in process_protein: {str(e)}", file=sys.stderr)
        print(traceback.format_exc(), file=sys.stderr)
        return {
            'status': 'error',
            'error': str(e),
            'analysis': {},
            'validation': {'is_valid': False, 'errors': [str(e)], 'warnings': []}
        }

def main():
    """Main entry point for command line usage"""
    parser = argparse.ArgumentParser(description='Process proteins with OpenBabel')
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
