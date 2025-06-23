#!/usr/bin/env python3
"""
Ligand RDKit processor: validates SMILES, calculates properties, generates 3D conformer (SDF, PDB).
Outputs JSON result to stdout. No OpenBabel or PDBQT conversion.
"""
import sys
import json
import os
import argparse
import traceback
from rdkit import Chem
from rdkit.Chem import Descriptors, Crippen, Lipinski, rdMolDescriptors, AllChem

def validate_smiles(smiles):
    try:
        mol = Chem.MolFromSmiles(smiles)
        return mol is not None
    except:
        return False

def calculate_properties(smiles):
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
    properties['lipinski_compliant'] = (
        properties['molecular_weight'] <= 500 and
        properties['logP'] <= 5 and
        properties['hbd'] <= 5 and
        properties['hba'] <= 10
    )
    return properties

def generate_3d_conformer(smiles, sdf_file, pdb_file):
    mol = Chem.MolFromSmiles(smiles)
    if mol is None:
        raise ValueError("Invalid SMILES string")
    mol = Chem.AddHs(mol)
    AllChem.EmbedMolecule(mol, randomSeed=42)
    AllChem.MMFFOptimizeMolecule(mol)
    # Write SDF
    writer = Chem.SDWriter(sdf_file)
    writer.write(mol)
    writer.close()
    # Write PDB
    Chem.MolToPDBFile(mol, pdb_file)
    return sdf_file, pdb_file

def main():
    parser = argparse.ArgumentParser(description='Ligand RDKit processor')
    parser.add_argument('--ligand', type=str, required=True, help='Ligand data as JSON string')
    parser.add_argument('--settings', type=str, required=True, help='Preparation settings as JSON string')
    args = parser.parse_args()
    try:
        ligand_data = json.loads(args.ligand)
        settings = json.loads(args.settings)
        smiles = ligand_data.get('smiles_string')
        ligand_id = ligand_data.get('id', 'ligand')
        if not smiles:
            raise ValueError('No SMILES string provided')
        if not validate_smiles(smiles):
            raise ValueError('Invalid SMILES string')
        properties = calculate_properties(smiles) if settings.get('calculate_properties', True) else {}
        # Output directory
        out_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'prepared_ligand', ligand_id, 'rdkit'))
        os.makedirs(out_dir, exist_ok=True)
        sdf_file = os.path.join(out_dir, f'{ligand_id}_prepared.sdf')
        pdb_file = os.path.join(out_dir, f'{ligand_id}_prepared.pdb')
        if settings.get('generate_conformers', True):
            generate_3d_conformer(smiles, sdf_file, pdb_file)
        result = {
            'status': 'success',
            'properties': properties,
            'sdf_file': sdf_file,
            'pdb_file': pdb_file
        }
        print(json.dumps(result))
    except Exception as e:
        print(json.dumps({
            'status': 'error',
            'error': str(e),
            'traceback': traceback.format_exc()
        }))
        sys.exit(1)

if __name__ == '__main__':
    main() 