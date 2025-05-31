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
            'formal_charge': Chem.rdmolops.GetFormalCharge(mol)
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
    """Check if OpenBabel is available"""
    try:
        # Try to find OpenBabel in common installation locations
        possible_paths = [
            'obabel',  # Try PATH first
            'C:\\Program Files\\OpenBabel-3.1.1\\obabel.exe',  # User provided path
            'C:\\Program Files\\OpenBabel-3.1.1\\bin\\obabel.exe',
            'C:\\Program Files (x86)\\OpenBabel-3.1.1\\bin\\obabel.exe',
            'C:\\OpenBabel-3.1.1\\bin\\obabel.exe'
        ]
        
        for path in possible_paths:
            try:
                print(f"Trying OpenBabel path: {path}", file=sys.stderr)
                result = subprocess.run([path, '-V'], capture_output=True, text=True)
                print(f"Result for {path}: returncode={result.returncode}, stdout={result.stdout}, stderr={result.stderr}", file=sys.stderr)
                if result.returncode == 0:
                    print(f"Found OpenBabel at: {path}", file=sys.stderr)
                    return path
            except Exception as e:
                print(f"Exception when trying {path}: {e}", file=sys.stderr)
                continue
        
        return False
    except Exception as e:
        print(f"Error checking OpenBabel: {str(e)}", file=sys.stderr)
        return False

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
        
        return {
            'pdbqt_content': pdbqt_content,
            'warnings': result.stderr if 'Warning' in result.stderr else '',
            'stdout': result.stdout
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
        
        # Calculate properties
        properties = calculate_properties(smiles)
        
        # If only calculating properties, return early
        if preparation_settings.get('calculate_properties_only', False):
            return {
                'status': 'success',
                'properties': properties,
                'warnings': ''
            }
        
        # Check if OpenBabel is available
        if not check_openbabel():
            return {
                'status': 'error',
                'error': 'OpenBabel is not installed or not in PATH. Please install OpenBabel and ensure it\'s in your system PATH.',
                'properties': properties
            }
        
        # Create temporary files
        temp_dir = tempfile.mkdtemp()
        sdf_file = os.path.join(temp_dir, f'{ligand_id}_input.sdf')
        output_file = os.path.join(temp_dir, f'{ligand_id}_prepared.pdbqt')
        
        try:
            # Generate 3D structure
            generate_3d_conformer(smiles, sdf_file)
            
            # Prepare with OpenBabel
            prep_result = prepare_with_openbabel(sdf_file, output_file, preparation_settings)
            
            return {
                'status': 'success',
                'pdbqt_content': prep_result['pdbqt_content'],
                'properties': properties,
                'warnings': prep_result.get('warnings', '')
            }
        finally:
            # Clean up temporary files
            import shutil
            shutil.rmtree(temp_dir)
        
    except Exception as e:
        return {
            'status': 'error',
            'error': str(e),
            'properties': properties if 'properties' in locals() else {}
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
