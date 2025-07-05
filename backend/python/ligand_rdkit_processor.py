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
from rdkit.Chem import SaltRemover
from rdkit.Chem import rdmolops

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

def standardize_molecule(mol):
    # Remove salts/fragments, keep largest fragment
    frags = rdmolops.GetMolFrags(mol, asMols=True, sanitizeFrags=True)
    if not frags:
        return None
    largest = max(frags, key=lambda m: m.GetNumAtoms())
    # Remove salts using SaltRemover
    remover = SaltRemover.SaltRemover()
    cleaned = remover.StripMol(largest, dontRemoveEverything=True)
    return cleaned

def main():
    parser = argparse.ArgumentParser(description='Ligand RDKit processor')
    parser.add_argument('--smiles', type=str, help='Input SMILES string')
    parser.add_argument('--pdb', type=str, help='Input PDB file')
    parser.add_argument('--ligand-name', type=str, default='ligand', help='Ligand name')
    parser.add_argument('--sdf-file', type=str, help='Output SDF file')
    parser.add_argument('--pdb-file', type=str, help='Output PDB file')
    parser.add_argument('--properties-only', action='store_true', help='Only calculate properties and standardize, no file output')
    args = parser.parse_args()
    try:
        sys.stderr.write(f"[DEBUG] Arguments: {args}\n")
        mol = None
        input_smiles = None
        if args.pdb and os.path.exists(args.pdb):
            mol = Chem.MolFromPDBFile(args.pdb, removeHs=False)
            if mol is None:
                raise ValueError('Failed to load molecule from PDB file')
        elif args.smiles:
            input_smiles = args.smiles
            mol = Chem.MolFromSmiles(args.smiles)
            if mol is None:
                raise ValueError('Invalid SMILES string')
        else:
            raise ValueError('No valid input: provide --pdb or --smiles')
        # Standardize molecule (remove salts/fragments)
        mol = standardize_molecule(mol)
        if mol is None:
            raise ValueError('Standardization failed or molecule is empty after salt removal')
        standardized_smiles = Chem.MolToSmiles(mol)
        # Calculate properties
        properties = calculate_properties(mol)
        # If only properties requested, output and exit
        if args.properties_only:
            result = {
                'status': 'success',
                'properties': properties,
                'standardized_smiles': standardized_smiles
            }
            print(json.dumps(result))
            return
        mol = generate_3d_conformer(mol)
        # Ensure output directory exists
        out_dir = os.path.dirname(args.sdf_file) if args.sdf_file else None
        if out_dir and not os.path.exists(out_dir):
            os.makedirs(out_dir, exist_ok=True)
            sys.stderr.write(f"[DEBUG] Created output directory: {out_dir}\n")
        # Write SDF
        if args.sdf_file:
            abs_sdf = os.path.abspath(args.sdf_file)
            writer = Chem.SDWriter(args.sdf_file)
            writer.write(mol)
            writer.close()
            sys.stderr.write(f"[DEBUG] Wrote SDF file: {abs_sdf} (exists: {os.path.exists(abs_sdf)})\n")
        # Write PDB
        if args.pdb_file:
            abs_pdb = os.path.abspath(args.pdb_file)
            Chem.MolToPDBFile(mol, args.pdb_file)
            sys.stderr.write(f"[DEBUG] Wrote PDB file: {abs_pdb} (exists: {os.path.exists(abs_pdb)})\n")
        backend_root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
        result = {
            'status': 'success',
            'properties': properties,
            'standardized_smiles': standardized_smiles,
            'sdf_file': os.path.relpath(args.sdf_file, backend_root) if args.sdf_file else None,
            'pdb_file': os.path.relpath(args.pdb_file, backend_root) if args.pdb_file else None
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