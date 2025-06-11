#!/usr/bin/env python3
"""
Ligand processing module using RDKit and OpenBabel
Handles SMILES processing, property calculation, and molecular preparation
"""

import sys
import json
import os
from rdkit import Chem
from rdkit.Chem import Descriptors, Crippen, Lipinski, rdMolDescriptors
from rdkit.Chem import AllChem
import subprocess
import tempfile
import argparse
import traceback
import logging

logger = logging.getLogger(__name__)

def validate_smiles(smiles):
    """Validate SMILES string using RDKit"""
    try:
        mol = Chem.MolFromSmiles(smiles)
        return mol is not None
    except:
        return False

def calculate_properties(smiles):
    """Calculate molecular properties using RDKit"""
    try:
        mol = Chem.MolFromSmiles(smiles)
        if mol is None:
            raise ValueError("Invalid SMILES string")
        
        properties = {
            'molecular_weight': Descriptors.MolWt(mol),
            'logP': Crippen.MolLogP(mol),
            'hbd': Lipinski.NumHDonors(mol),
            'hba': Lipinski.NumHAcceptors(mol),
            'rotatable_bonds': Descriptors.NumRotatableBonds(mol),
            'tpsa': Descriptors.TPSA(mol),
            'num_aromatic_rings': Descriptors.NumAromaticRings(mol),
            'num_heavy_atoms': mol.GetNumHeavyAtoms(),
            'formal_charge': Chem.rdmolops.GetFormalCharge(mol),
            'molecular_formula': Chem.rdMolDescriptors.CalcMolFormula(mol)
        }
        
        # Check Lipinski's Rule of Five
        properties['lipinski_compliant'] = (
            properties['molecular_weight'] <= 500 and
            properties['logP'] <= 5 and
            properties['hbd'] <= 5 and
            properties['hba'] <= 10
        )
        
        return properties
    except Exception as e:
        raise Exception(f"Property calculation failed: {str(e)}")

def generate_3d_conformer(smiles, output_file):
    """Generate 3D conformer using RDKit"""
    try:
        mol = Chem.MolFromSmiles(smiles)
        if mol is None:
            raise ValueError("Invalid SMILES string")
        
        # Add hydrogens
        mol = Chem.AddHs(mol)
        
        # Generate 3D coordinates
        AllChem.EmbedMolecule(mol, randomSeed=42)
        AllChem.MMFFOptimizeMolecule(mol)
        
        # Write to SDF file
        writer = Chem.SDWriter(output_file)
        writer.write(mol)
        writer.close()
        
        return output_file
    except Exception as e:
        raise Exception(f"3D conformer generation failed: {str(e)}")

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

def prepare_with_openbabel(input_file, output_file, settings):
    """Prepare ligand using OpenBabel"""
    try:
        obabel_path = check_openbabel()
        if not obabel_path:
            raise Exception("OpenBabel is not installed or not in PATH. Please install OpenBabel and ensure it's in your system PATH.")
            
        # Build OpenBabel command
        cmd = [obabel_path, input_file, '-O', output_file]
        
        if settings.get('remove_water', False):
            cmd.extend(['--delete', 'water'])
        
        if settings.get('add_hydrogens', False):
            cmd.append('-h')
        
        if settings.get('assign_charges', False):
            cmd.extend(['--partialcharge', 'gasteiger'])
            if settings.get('ph'):
                cmd.extend(['-p', str(settings['ph'])])
        
        if settings.get('optimize_geometry', False):
            cmd.extend(['--gen3d', '--ff', 'MMFF94'])
        
        # Set output format
        output_format = settings.get('output_format', 'pdbqt').lower()
        if output_format == 'pdbqt':
            cmd.append('-f')
        
        print(f"Executing OpenBabel command: {' '.join(cmd)}", file=sys.stderr)
        
        # Execute command
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
        
        if result.returncode != 0:
            print(f"OpenBabel stderr: {result.stderr}", file=sys.stderr)
            raise Exception(f"OpenBabel failed: {result.stderr}")
        
        # Read the output file content
        if not os.path.exists(output_file):
            raise Exception("OpenBabel did not create output file")
            
        with open(output_file, 'r') as f:
            pdbqt_content = f.read()
            
        if not pdbqt_content:
            raise Exception("OpenBabel produced empty output")
        
        # Convert PDBQT back to SMILES to get the prepared SMILES
        temp_smiles_file = output_file + '.smi'
        smiles_cmd = [obabel_path, output_file, '-O', temp_smiles_file, '-osmi']
        smiles_result = subprocess.run(smiles_cmd, capture_output=True, text=True, timeout=30)
        
        prepared_smiles = None
        if smiles_result.returncode == 0 and os.path.exists(temp_smiles_file):
            with open(temp_smiles_file, 'r') as f:
                prepared_smiles = f.read().strip()
            os.remove(temp_smiles_file)
        
        return {
            'pdbqt_content': pdbqt_content,
            'warnings': result.stderr if 'Warning' in result.stderr else '',
            'stdout': result.stdout,
            'prepared_smiles': prepared_smiles
        }
        
    except subprocess.TimeoutExpired:
        raise Exception("OpenBabel processing timeout")
    except Exception as e:
        raise Exception(f"OpenBabel preparation failed: {str(e)}")

def process_ligand(ligand_data, preparation_settings):
    """Main function to process a ligand"""
    try:
        smiles = ligand_data.get('smiles_string')
        ligand_id = ligand_data.get('id')
        ligand_name = ligand_data.get('name', f'ligand_{ligand_id}')

        if not smiles:
            raise ValueError("No SMILES string provided")

        # Validate SMILES
        if not validate_smiles(smiles):
            raise ValueError("Invalid SMILES string")

        # Calculate properties only if the setting is true
        properties = {} # Initialize properties dictionary
        if preparation_settings.get('calculate_properties', False):
            properties = calculate_properties(smiles)

        # If only calculating properties, and that setting is true, return early
        if preparation_settings.get('calculate_properties', False) and \
           preparation_settings.get('calculate_properties_only', False):
            return {
                'status': 'success',
                'properties': properties,
                'warnings': '',
                'prepared_smiles': smiles
            }

        # Check if OpenBabel is available if not just calculating properties
        if not preparation_settings.get('calculate_properties', False) or \
           not preparation_settings.get('calculate_properties_only', False):
            if not check_openbabel():
                return {
                    'status': 'error',
                    'error': 'OpenBabel is not installed or not in PATH. Please install OpenBabel and ensure it\'s in your system PATH.',
                    'properties': properties,
                    'prepared_smiles': smiles
                }

        # Create temporary files if not just calculating properties
        temp_dir = None
        sdf_file = None
        output_file = None
        if not preparation_settings.get('calculate_properties', False) or \
           not preparation_settings.get('calculate_properties_only', False):
            temp_dir = tempfile.mkdtemp()
            sdf_file = os.path.join(temp_dir, f'{ligand_id}_input.sdf')
            output_file = os.path.join(temp_dir, f'{ligand_id}_prepared.pdbqt')

        try:
            # Generate 3D structure only if generate_conformers is true and not just calculating properties
            if preparation_settings.get('generate_conformers', False) and \
               (not preparation_settings.get('calculate_properties', False) or not preparation_settings.get('calculate_properties_only', False)):
                generate_3d_conformer(smiles, sdf_file)
            elif not preparation_settings.get('calculate_properties', False) or not preparation_settings.get('calculate_properties_only', False):
                 # Create a dummy input file if no conformers are generated, 
                 # as OpenBabel still needs an input file.
                with open(sdf_file, 'w') as f:
                    f.write("// No conformers generated\n") # Write a placeholder

            # Prepare with OpenBabel if not just calculating properties
            prep_result = None
            if not preparation_settings.get('calculate_properties', False) or \
               not preparation_settings.get('calculate_properties_only', False):
                # Pass a copy of settings, potentially modifying for OpenBabel specifics
                openbabel_settings = preparation_settings.copy()

                # OpenBabel handles --gen3d differently, so we might need to adjust
                # based on whether generate_conformers was true.
                # However, since generate_3d_conformer already produced an SDF,
                # we pass that SDF to OpenBabel. We should remove --gen3d from 
                # openbabel_settings if generate_conformers was handled before.
                # But given the current OpenBabel command structure which *can* take
                # an SDF and output PDBQT, let's keep the --gen3d flag conditional
                # in prepare_with_openbabel based on the original setting.
                # The generate_3d_conformer step primarily ensures an initial 3D structure exists in SDF.

                prep_result = prepare_with_openbabel(sdf_file, output_file, openbabel_settings)


            # Return results
            result = {
                'status': 'success',
                'properties': properties, # Include properties regardless if calculated
                'warnings': '',
                'pdbqt_content': None,
                'prepared_smiles': smiles  # Default to original SMILES
            }
            if prep_result:
                result['pdbqt_content'] = prep_result['pdbqt_content']
                result['warnings'] = prep_result.get('warnings', '')
                # Use the prepared SMILES from OpenBabel if available
                if prep_result.get('prepared_smiles'):
                    result['prepared_smiles'] = prep_result['prepared_smiles']

            return result


        finally:
            # Clean up temporary files
            if temp_dir and os.path.exists(temp_dir):
                import shutil
                shutil.rmtree(temp_dir)

    except Exception as e:
        return {
            'status': 'error',
            'error': str(e),
            'properties': properties if 'properties' in locals() else {},
            'prepared_smiles': smiles if 'smiles' in locals() else None
        }

def main():
    """Main entry point for command line usage"""
    parser = argparse.ArgumentParser(description='Process ligands with RDKit and OpenBabel')
    parser.add_argument('--ligand', type=str, help='Ligand data as JSON string')
    parser.add_argument('--settings', type=str, help='Preparation settings as JSON string')
    parser.add_argument('--test-rdkit', action='store_true', help='Test RDKit initialization')
    
    args = parser.parse_args()
    
    if args.test_rdkit:
        try:
            # Test RDKit initialization
            mol = Chem.MolFromSmiles('CC(=O)OC1=CC=CC=C1C(=O)O')  # Aspirin
            if mol is None:
                print("RDKit initialization failed: Could not create molecule")
                sys.exit(1)
            print("RDKit initialization successful")
            print(f"RDKit version: {Chem.rdBase.rdkitVersion}")
            sys.exit(0)
        except Exception as e:
            print(f"RDKit initialization failed: {str(e)}")
            sys.exit(1)
    
    if not args.ligand or not args.settings:
        print(json.dumps({
            'status': 'error',
            'error': 'Missing required arguments: --ligand and --settings'
        }))
        sys.exit(1)
    
    try:
        ligand_data = json.loads(args.ligand)
        settings = json.loads(args.settings)
        result = process_ligand(ligand_data, settings)
        print(json.dumps(result))
    except json.JSONDecodeError as e:
        print(json.dumps({
            'status': 'error',
            'error': f'Invalid JSON: {str(e)}'
        }))
        sys.exit(1)
    except Exception as e:
        print(json.dumps({
            'status': 'error',
            'error': str(e),
            'traceback': traceback.format_exc()
        }))
        sys.exit(1)

if __name__ == '__main__':
    main()
