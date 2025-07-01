#!/usr/bin/env python3
"""
Ligand RDKit processor: validates SMILES or processes PDB, calculates properties, generates 3D conformer (SDF, PDB).
Outputs JSON result to stdout. No OpenBabel or PDBQT conversion.
"""
import sys
import json
import os
import argparse
import traceback
from rdkit import Chem
from rdkit.Chem import Descriptors, Crippen, Lipinski, rdMolDescriptors, AllChem

def calculate_properties(mol):
    if mol is None:
        raise ValueError("Invalid molecule")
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

def generate_3d_conformer(mol):
    mol = Chem.AddHs(mol)
    AllChem.EmbedMolecule(mol, randomSeed=42)
    # Try MMFF minimization first
    mmff_ok = False
    try:
        mmff_props = AllChem.MMFFGetMoleculeProperties(mol, mmffVariant='MMFF94')
        if mmff_props is not None:
            mmff_ok = (AllChem.MMFFOptimizeMolecule(mol, mmff_props) == 0)
    except Exception as e:
        mmff_ok = False
    if not mmff_ok:
        # Fallback to UFF
        try:
            uff_ok = (AllChem.UFFOptimizeMolecule(mol) == 0)
            if not uff_ok:
                raise ValueError("UFF minimization failed")
        except Exception as e:
            raise ValueError("Both MMFF and UFF minimization failed: %s" % str(e))
    return mol

def main():
    parser = argparse.ArgumentParser(description='Ligand RDKit processor')
    parser.add_argument('--smiles', type=str, help='Input SMILES string')
    parser.add_argument('--pdb', type=str, help='Input PDB file')
    parser.add_argument('--ligand-name', type=str, default='ligand', help='Ligand name')
    parser.add_argument('--sdf-file', type=str, required=True, help='Output SDF file')
    parser.add_argument('--pdb-file', type=str, required=True, help='Output PDB file')
    args = parser.parse_args()
    try:
        sys.stderr.write(f"[DEBUG] Arguments: {args}\n")
        mol = None
        if args.pdb and os.path.exists(args.pdb):
            mol = Chem.MolFromPDBFile(args.pdb, removeHs=False)
            if mol is None:
                raise ValueError('Failed to load molecule from PDB file')
        elif args.smiles:
            mol = Chem.MolFromSmiles(args.smiles)
            if mol is None:
                raise ValueError('Invalid SMILES string')
        else:
            raise ValueError('No valid input: provide --pdb or --smiles')
        mol = generate_3d_conformer(mol)
        properties = calculate_properties(mol)
        # Ensure output directory exists
        out_dir = os.path.dirname(args.sdf_file)
        sys.stderr.write(f"[DEBUG] Output directory: {out_dir}\n")
        sys.stderr.write(f"[DEBUG] Output directory exists: {os.path.exists(out_dir)}\n")
        if out_dir and not os.path.exists(out_dir):
            os.makedirs(out_dir, exist_ok=True)
            sys.stderr.write(f"[DEBUG] Created output directory: {out_dir}\n")
        # Write SDF
        abs_sdf = os.path.abspath(args.sdf_file)
        writer = Chem.SDWriter(args.sdf_file)
        writer.write(mol)
        writer.close()
        sys.stderr.write(f"[DEBUG] Wrote SDF file: {abs_sdf} (exists: {os.path.exists(abs_sdf)})\n")
        # Write PDB
        abs_pdb = os.path.abspath(args.pdb_file)
        Chem.MolToPDBFile(mol, args.pdb_file)
        sys.stderr.write(f"[DEBUG] Wrote PDB file: {abs_pdb} (exists: {os.path.exists(abs_pdb)})\n")
        backend_root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
        result = {
            'status': 'success',
            'properties': properties,
            'sdf_file': os.path.relpath(args.sdf_file, backend_root),
            'pdb_file': os.path.relpath(args.pdb_file, backend_root)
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