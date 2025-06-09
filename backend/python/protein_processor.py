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
import logging
from Bio import PDB
from Bio.PDB import PDBIO, Select
import requests
from pathlib import Path
from datetime import datetime
import shutil

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='[%(asctime)s] %(levelname)s: %(message)s',
    datefmt='%Y-%m-%d %H:%M:%S'
)
logger = logging.getLogger(__name__)

class ChainSelect(Select):
    """Select specific chains from PDB structure"""
    def __init__(self, chain_ids):
        self.chain_ids = chain_ids if chain_ids else []
    
    def accept_chain(self, chain):
        return not self.chain_ids or chain.get_id() in self.chain_ids

def download_pdb(pdb_id, output_file):
    """Download PDB file from RCSB."""
    logger.info(f"Downloading PDB file for {pdb_id}")
    url = f"https://files.rcsb.org/download/{pdb_id}.pdb"
    try:
        response = requests.get(url)
        response.raise_for_status()
        with open(output_file, 'w') as f:
            f.write(response.text)
        logger.info(f"Successfully downloaded PDB file to {output_file}")
        return True
    except Exception as e:
        logger.error(f"Failed to download PDB file: {str(e)}")
        return False

def check_openbabel():
    """Check if OpenBabel is available and return its path."""
    logger.info("Checking OpenBabel availability")
    
    # Check conda environment first
    conda_path = os.environ.get('CONDA_PREFIX')
    if conda_path:
        logger.info(f"Found conda environment at: {conda_path}")
        # Use the exact path where OpenBabel is installed in conda
        obabel_path = os.path.join(conda_path, 'Library', 'bin', 'obabel.exe')
        logger.info(f"Checking OpenBabel at: {obabel_path}")
        
        if os.path.exists(obabel_path):
            try:
                # Use -H option which shows help without requiring input files
                result = subprocess.run([obabel_path, '-H'], 
                                     capture_output=True, 
                                     text=True, 
                                     check=True)
                logger.info(f"Found OpenBabel in conda environment: {obabel_path}")
                # Extract version from help output
                version_line = [line for line in result.stdout.split('\n') if 'Open Babel' in line][0]
                logger.info(f"OpenBabel version: {version_line}")
                return obabel_path
            except Exception as e:
                logger.error(f"Error checking OpenBabel at {obabel_path}: {str(e)}")
    
    # If not found in conda, check other possible locations
    possible_paths = [
        'C:\\Program Files\\miniconda3\\envs\\openbabel_env\\Library\\bin\\obabel.exe',
        'obabel'  # If it's in PATH
    ]
    
    for path in possible_paths:
        logger.info(f"Checking path: {path}")
        try:
            # Use -H option which shows help without requiring input files
            result = subprocess.run([path, '-H'], 
                                 capture_output=True, 
                                 text=True, 
                                 check=True)
            logger.info(f"Found OpenBabel at: {path}")
            # Extract version from help output
            version_line = [line for line in result.stdout.split('\n') if 'Open Babel' in line][0]
            logger.info(f"OpenBabel version: {version_line}")
            return path
        except Exception as e:
            logger.error(f"Error checking OpenBabel at {path}: {str(e)}")
            continue
    
    raise Exception("OpenBabel not found. Please install OpenBabel and ensure it's in your PATH.")

def create_pdb_from_sequence(sequence, output_file):
    """Create a basic PDB structure from FASTA sequence"""
    logger.info(f"Creating PDB from sequence, output file: {output_file}")
    try:
        # Remove header lines and clean sequence
        lines = sequence.strip().split('\n')
        clean_sequence = ''
        for line in lines:
            if not line.startswith('>'):
                clean_sequence += line.strip()
        
        logger.info(f"Cleaned sequence length: {len(clean_sequence)}")
        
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
        
        logger.info(f"Successfully created PDB file with {residue_num-1} residues")
        return output_file
        
    except Exception as e:
        logger.error(f"Failed to create PDB from sequence: {str(e)}")
        raise Exception(f"Failed to create PDB from sequence: {str(e)}")

def analyze_pdb_structure(pdb_file):
    """Analyze PDB structure and extract information"""
    logger.info(f"Analyzing PDB structure: {pdb_file}")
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
        
        logger.info(f"Analysis results: {json.dumps(analysis, indent=2)}")
        return analysis
        
    except Exception as e:
        logger.error(f"Error analyzing PDB structure: {str(e)}")
        # Return basic analysis if parsing fails
        return {
            'num_models': 1,
            'chains': [{'id': 'A', 'residues': 0, 'atoms': 0}],
            'residue_count': 0,
            'atom_count': 0,
            'missing_residues': [],
            'hetero_atoms': []
        }

def prepare_with_openbabel(input_file, output_file, preparation_settings):
    """Prepare protein structure using OpenBabel."""
    logger.info(f"Preparing protein with OpenBabel: {input_file} -> {output_file}")
    logger.info(f"Preparation settings: {json.dumps(preparation_settings, indent=2)}")
    
    try:
        obabel_path = check_openbabel()
        
        # Build OpenBabel command
        cmd = [
            obabel_path,
            input_file,
            '-O', output_file,
            '-xr',  # Remove non-standard residues
            '-p', str(preparation_settings.get('ph', 7.4)),  # Set pH
        ]
        
        # Add preparation options
        if preparation_settings.get('add_hydrogens', True):
            cmd.append('-h')
        if preparation_settings.get('assign_charges', True):
            cmd.append('-c')
        if preparation_settings.get('remove_heteroatoms', True):
            cmd.append('-d')
        if preparation_settings.get('remove_water', True):
            cmd.append('-x')
            
        logger.info(f"Executing OpenBabel command: {' '.join(cmd)}")
        
        # Run OpenBabel
        result = subprocess.run(cmd, capture_output=True, text=True, check=True)
        
        # Check if output file was created and has content
        if not os.path.exists(output_file) or os.path.getsize(output_file) == 0:
            raise Exception("OpenBabel created an empty output file")
            
        logger.info("OpenBabel preparation completed successfully")
        logger.info(f"Output file created: {output_file}")
        
        return {
            'status': 'success',
            'output_file': output_file
        }
        
    except subprocess.CalledProcessError as e:
        error_msg = f"OpenBabel failed: {e.stderr}"
        logger.error(error_msg)
        raise Exception(error_msg)
    except Exception as e:
        error_msg = f"OpenBabel preparation failed: {str(e)}"
        logger.error(error_msg)
        raise Exception(error_msg)

def validate_protein_structure(pdb_file):
    """Validate protein structure"""
    logger.info(f"Validating protein structure: {pdb_file}")
    try:
        # Basic validation - check if file exists and has content
        if not os.path.exists(pdb_file):
            logger.error("File does not exist")
            return {
                'is_valid': False,
                'errors': ['File does not exist'],
                'warnings': []
            }
        
        with open(pdb_file, 'r') as f:
            content = f.read().strip()
        
        if not content:
            logger.error("File is empty")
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
        
        logger.info(f"Validation results: {json.dumps(validation, indent=2)}")
        return validation
        
    except Exception as e:
        logger.error(f"Validation failed: {str(e)}")
        return {
            'is_valid': False,
            'errors': [f"Validation failed: {str(e)}"],
            'warnings': []
        }

def process_protein(protein_data, preparation_settings):
    """Process a single protein."""
    logger.info(f"Processing protein {protein_data['id']}: {protein_data['name']}")
    
    # Create temporary directory
    temp_dir = tempfile.mkdtemp()
    logger.info(f"Created temporary directory: {temp_dir}")
    
    try:
        # Download PDB file
        pdb_id = protein_data['pdb_id']
        input_file = os.path.join(temp_dir, f"{protein_data['id']}_input.pdb")
        if not download_pdb(pdb_id, input_file):
            raise Exception(f"Failed to download PDB file for {pdb_id}")
            
        # Prepare with OpenBabel
        output_file = os.path.join(temp_dir, f"{protein_data['id']}_prepared.pdbqt")
        prep_result = prepare_with_openbabel(input_file, output_file, preparation_settings)
        
        # Read the prepared PDBQT content
        with open(output_file, 'r') as f:
            pdbqt_content = f.read()
            
        return {
            'status': 'success',
            'protein_id': protein_data['id'],
            'prepared_pdbqt': pdbqt_content,
            'preparation_settings': preparation_settings
        }
        
    except Exception as e:
        logger.error(f"Error in process_protein: {str(e)}")
        raise
    finally:
        # Clean up temporary directory
        try:
            shutil.rmtree(temp_dir)
        except Exception as e:
            logger.error(f"Error cleaning up temporary directory: {str(e)}")

def main():
    """Main function to process protein data from command line arguments."""
    try:
        # Get input data from command line arguments
        if len(sys.argv) != 2:
            raise Exception("Usage: python protein_processor.py '{\"protein_data\": {...}, \"preparation_settings\": {...}}'")
            
        input_data = json.loads(sys.argv[1])
        protein_data = input_data['protein_data']
        preparation_settings = input_data['preparation_settings']
        
        # Process the protein
        result = process_protein(protein_data, preparation_settings)
        
        # Output result as JSON
        print(json.dumps(result))
        
    except Exception as e:
        logger.error(f"Error in main: {str(e)}")
        error_result = {
            'status': 'error',
            'error': str(e)
        }
        print(json.dumps(error_result))
        sys.exit(1)

if __name__ == '__main__':
    main()
