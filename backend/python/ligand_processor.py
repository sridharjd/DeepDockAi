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

# Configure logging to output to stderr
logging.basicConfig(level=logging.INFO, stream=sys.stderr, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

def validate_smiles(smiles):
    """Validate SMILES string using RDKit"""
    logger.info(f"[{validate_smiles.__name__}] Validating SMILES: {smiles}")
    try:
        mol = Chem.MolFromSmiles(smiles)
        return mol is not None
    except:
        return False

def calculate_properties(smiles):
    """Calculate molecular properties using RDKit"""
    logger.info(f"[{calculate_properties.__name__}] Calculating properties for SMILES: {smiles}")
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
    logger.info(f"[{generate_3d_conformer.__name__}] Generating 3D conformer for SMILES: {smiles}")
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

def check_openbabel(explicit_path=None):
    """Check if OpenBabel is available and return its path."""
    logger.info("Checking OpenBabel availability")
    
    # Prioritize explicit path if provided
    if explicit_path:
        obabel_exe_path = os.path.join(explicit_path, 'obabel.exe')
        logger.info(f"Checking explicit OpenBabel executable at: {obabel_exe_path}")
        if os.path.exists(obabel_exe_path) and os.path.isfile(obabel_exe_path):
            try:
                logger.info(f"Executing check_openbabel command: {obabel_exe_path} -H")
                # Run obabel.exe directly with its full path
                result = subprocess.run(f'"{obabel_exe_path}" -H', 
                                     capture_output=True, 
                                     text=True, 
                                     check=False, # Do not raise exception on non-zero exit code yet
                                     shell=True) # Use shell=True for command string on Windows
                
                logger.info(f"Batch script stdout:\n{result.stdout}")
                logger.info(f"Batch script stderr:\n{result.stderr}")
                logger.info(f"Batch script exit code: {result.returncode}")

                if result.returncode != 0:
                    raise subprocess.CalledProcessError(result.returncode, f'"{obabel_exe_path}" -H', output=result.stdout, stderr=result.stderr)

                logger.info(f"Found OpenBabel at explicit path: {obabel_exe_path}")
                version_line = [line for line in result.stdout.split('\n') if 'Open Babel' in line][0]
                logger.info(f"OpenBabel version: {version_line}")
                return obabel_exe_path
            except Exception as e:
                logger.error(f"Error checking explicit OpenBabel path {obabel_exe_path}: {str(e)}")

    # Fallback: Check system PATH directly for 'obabel'
    logger.info("Checking OpenBabel in system PATH directly as fallback.")
    try:
        logger.info(f"Executing check_openbabel command: obabel -H")
        # Run obabel directly from system PATH
        result = subprocess.run(['obabel', '-H'], 
                                 capture_output=True, 
                                 text=True, 
                                 check=False, # Do not raise exception on non-zero exit code yet
                                 shell=True) # Use shell=True for system PATH on Windows as well

        logger.info(f"Batch script stdout:\n{result.stdout}")
        logger.info(f"Batch script stderr:\n{result.stderr}")
        logger.info(f"Batch script exit code: {result.returncode}")

        if result.returncode != 0:
            raise subprocess.CalledProcessError(result.returncode, 'obabel -H', output=result.stdout, stderr=result.stderr)

        logger.info("Found OpenBabel in system PATH: obabel")
        version_line = [line for line in result.stdout.split('\n') if 'Open Babel' in line][0]
        logger.info(f"OpenBabel version: {version_line}")
        return 'obabel'
    except Exception as e:
        logger.error(f"Error checking OpenBabel in system PATH: {str(e)}")

    raise Exception("OpenBabel not found. Please install OpenBabel and ensure it's in your PATH or provide the correct explicit path.")

def prepare_with_openbabel(obabel_executable_path, input_file, output_file, settings):
    """Prepare ligand using OpenBabel"""
    logger.info(f"[{prepare_with_openbabel.__name__}] Preparing with OpenBabel. Input: {input_file}, Output: {output_file}")
    try:
        # Build OpenBabel command arguments
        cmd_args = [input_file, '-O', output_file]
        
        if settings.get('remove_water', False):
            cmd_args.extend(['--delete', 'water'])
        
        if settings.get('add_hydrogens', False):
            cmd_args.append('-h')
        
        if settings.get('assign_charges', False):
            cmd_args.extend(['--partialcharge', 'gasteiger'])
            if settings.get('ph'):
                cmd_args.extend(['-p', str(settings['ph'])])
        
        if settings.get('optimize_geometry', False):
            cmd_args.extend(['--gen3d', '--ff', 'MMFF94'])
        
        # Construct the full command string, quoting the executable path if it contains spaces
        command_str = f'"{obabel_executable_path}"' + ' ' + ' '.join(cmd_args)
        print(f"Executing OpenBabel command: {command_str}", file=sys.stderr)
        
        # Execute command using shell=True for Windows compatibility
        result = subprocess.run(command_str, capture_output=True, text=True, timeout=120, shell=True)
        
        if result.returncode != 0:
            print(f"OpenBabel stderr: {result.stderr}", file=sys.stderr)
            raise Exception(f"OpenBabel failed: {result.stderr}")
        
        # Read the output file content
        if not os.path.exists(output_file):
            raise Exception("OpenBabel did not create output file")
            
        # Convert output PDBQT back to SMILES to get the prepared SMILES
        temp_smiles_file = output_file + '.smi'
        smiles_command_str = f'"{obabel_executable_path}" {output_file} -O {temp_smiles_file} -osmi'
        smiles_result = subprocess.run(smiles_command_str, capture_output=True, text=True, timeout=30, shell=True)
        
        prepared_smiles = None
        if os.path.exists(temp_smiles_file):
            with open(temp_smiles_file, 'r') as f:
                prepared_smiles = f.read().strip()
            os.remove(temp_smiles_file)

        return {
            'prepared_file_path': output_file, # Return the path to the saved file
            'warnings': result.stderr if 'Warning' in result.stderr else '',
            'stdout': result.stdout,
            'prepared_smiles': prepared_smiles
        }
        
    except subprocess.TimeoutExpired:
        raise Exception("OpenBabel processing timeout")
    except Exception as e:
        raise Exception(f"OpenBabel preparation failed: {str(e)}")

def process_ligand(ligand_data, preparation_settings, openbabel_path=None):
    """Main function to process a ligand"""
    logger.info(f"[{process_ligand.__name__}] Starting processing for ligand ID: {ligand_data.get('id')}")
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
        obabel_executable_path = None
        if not preparation_settings.get('calculate_properties', False) or \
           not preparation_settings.get('calculate_properties_only', False):
            try:
                obabel_executable_path = check_openbabel(explicit_path=openbabel_path)
            except Exception as e:
                return {
                    'status': 'error',
                    'error': str(e),
                    'properties': properties,
                    'prepared_smiles': smiles
                }
            if not obabel_executable_path:
                return {
                    'status': 'error',
                    'error': 'OpenBabel is not installed or not in PATH. Please install OpenBabel and ensure it\'s in your system PATH.',
                    'properties': properties,
                    'prepared_smiles': smiles
                }

        # Define persistent output directory for prepared ligands
        # This should be relative to the backend directory, or an absolute path if preferred.
        # Let's assume it's relative to the current working directory of the script.
        script_dir = os.path.dirname(os.path.abspath(__file__))
        backend_dir = os.path.join(script_dir, '..') # Navigate up to 'backend'
        prepared_ligand_root_dir = os.path.join(backend_dir, 'prepared_ligand')

        # Create a unique directory for each ligand's prepared files
        ligand_base_output_dir = os.path.join(prepared_ligand_root_dir, ligand_id)
        
        # Create specific subdirectories for PDB and PDBQT within the ligand's directory
        pdb_output_dir = os.path.join(ligand_base_output_dir, 'pdb')
        pdbqt_output_dir = os.path.join(ligand_base_output_dir, 'pdbqt')

        os.makedirs(pdb_output_dir, exist_ok=True)
        os.makedirs(pdbqt_output_dir, exist_ok=True)
        logger.info(f"[{process_ligand.__name__}] Created ligand output directories: PDB: {pdb_output_dir}, PDBQT: {pdbqt_output_dir}")

        # Define input file path within the PDB subdirectory
        sdf_file = os.path.join(pdb_output_dir, f'{ligand_id}_input.sdf')
        
        # Get desired output formats, default to PDBQT if not specified or empty
        output_formats = preparation_settings.get('output_formats', ['PDBQT'])
        if not isinstance(output_formats, list) or not output_formats:
            output_formats = ['PDBQT'] # Ensure it's a list and not empty

        prepared_file_paths = {}
        prepared_smiles_result = smiles # Initialize with original SMILES

        try:
            # Generate 3D structure only if generate_conformers is true and not just calculating properties
            if preparation_settings.get('generate_conformers', False) and \
               (not preparation_settings.get('calculate_properties', False) or not preparation_settings.get('calculate_properties_only', False)):
                generate_3d_conformer(smiles, sdf_file)
            elif not preparation_settings.get('calculate_properties', False) or not preparation_settings.get('calculate_properties_only', False):
                 # Create a dummy input file if no conformers are generated,
                 # as OpenBabel still needs an input file.
                with open(sdf_file, 'w') as f:
                    f.write("") # Write an empty file instead of a comment line to avoid issues

            # Prepare with OpenBabel for each desired format
            if not preparation_settings.get('calculate_properties', False) or \
               not preparation_settings.get('calculate_properties_only', False):
                
                for fmt in output_formats:
                    if fmt.lower() == 'pdbqt':
                        output_file_current_format = os.path.join(pdbqt_output_dir, f'{ligand_id}_prepared.{fmt.lower()}')
                    elif fmt.lower() == 'pdb':
                        output_file_current_format = os.path.join(pdb_output_dir, f'{ligand_id}_prepared.{fmt.lower()}')
                    else:
                        # Fallback for other formats, or if a new format is added that isn't pdb/pdbqt specifically
                        output_file_current_format = os.path.join(ligand_base_output_dir, f'{ligand_id}_prepared.{fmt.lower()}')

                    openbabel_settings = preparation_settings.copy()
                    openbabel_settings['output_format'] = fmt.lower() # Pass the specific format to OpenBabel

                    logger.info(f"[{process_ligand.__name__}] Preparing {ligand_id} in {fmt} format.")
                    prep_result = prepare_with_openbabel(obabel_executable_path, sdf_file, output_file_current_format, openbabel_settings)
                    
                    if prep_result and prep_result.get('prepared_file_path'):
                        # Convert absolute path to relative path from backend directory
                        relative_path = os.path.relpath(prep_result['prepared_file_path'], backend_dir)
                        prepared_file_paths[fmt.lower()] = relative_path
                        # Update prepared_smiles if it comes from this conversion (e.g., from PDBQT)
                        if prep_result.get('prepared_smiles'):
                            prepared_smiles_result = prep_result['prepared_smiles']
                    else:
                        logger.warning(f"[{process_ligand.__name__}] Failed to generate {fmt} for {ligand_id}")

            # Return results
            result = {
                'status': 'success',
                'properties': properties, # Include properties regardless if calculated
                'warnings': '',
                'prepared_file_paths': prepared_file_paths, # Return all prepared file paths
                'prepared_smiles': prepared_smiles_result # Use the last prepared SMILES
            }

            # Consolidate warnings if any occurred during OpenBabel calls
            # (Currently, prepare_with_openbabel returns warnings, but we need to accumulate them if multiple calls occur)
            # For now, we'll just take the last one or accumulate if necessary in a future iteration.

            return result


        finally:
            # Clean up temporary input file if it was created and is no longer needed
            # The output file is now persistently stored.
            if os.path.exists(sdf_file):
                os.remove(sdf_file)

    except Exception as e:
        # Clean up the created ligand_output_dir on error if it was created
        if 'ligand_output_dir' in locals() and os.path.exists(ligand_base_output_dir):
            import shutil
            shutil.rmtree(ligand_base_output_dir)

        return {
            'status': 'error',
            'error': str(e),
            'properties': properties if 'properties' in locals() else {},
            'prepared_smiles': smiles if 'smiles' in locals() else None
        }

def main():
    """Main entry point for command line usage"""
    print("Python ligand_processor.py started.", file=sys.stderr, flush=True)
    parser = argparse.ArgumentParser(description='Process ligands with RDKit and OpenBabel')
    parser.add_argument('--ligand', type=str, help='Ligand data as JSON string')
    parser.add_argument('--settings', type=str, help='Preparation settings as JSON string')
    parser.add_argument('--openbabel-path', type=str, help='Explicit path to OpenBabel executable (e.g., obabel.exe)', default=None)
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
        result = process_ligand(ligand_data, settings, args.openbabel_path)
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
