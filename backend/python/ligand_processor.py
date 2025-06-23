#!/usr/bin/env python3
"""
Ligand processor: prepares ligand using MGLTools prepare_ligand4.py, starting from a SMILES string.
- Converts SMILES to PDB using OpenBabel from MGLTools.
- Calls prepare_ligand4.py (with MGLTools Python) to generate PDBQT.
- Always adds hydrogens.
- Outputs JSON result to stdout.
"""
import sys
import json
import os
import argparse
import traceback
import subprocess
import uuid
import tempfile

def smiles_to_pdbqt(smiles, ligand_name, output_pdbqt, obabel_path):
    temp_smi = f"{ligand_name}_temp.smi"
    temp_pdb = f"{ligand_name}_temp.pdb"
    
    with open(temp_smi, 'w') as f:
        f.write(f"{smiles} {ligand_name}\n")
    
    # Step 1: SMILES to PDB with hydrogens using OpenBabel
    cmd1 = [
        obabel_path,
        "-i", "smi", temp_smi,
        "-o", "pdb", "-O", temp_pdb,
        "--gen3d", "-h"
    ]
    print("[INFO] Running OpenBabel (SMILES to PDB):", " ".join(cmd1), file=sys.stderr)
    result1 = subprocess.run(cmd1, capture_output=True)
    if result1.returncode != 0 or not os.path.exists(temp_pdb):
        print("[ERROR] OpenBabel SMILES to PDB failed:", result1.stderr.decode(), file=sys.stderr)
        os.remove(temp_smi)
        return False, result1.stderr.decode()
    
    # Step 2: Use MGLTools prepare_ligand4.py to generate PDBQT
    mgltools_python = "C:\\Program Files (x86)\\MGLTools-1.5.7\\python.exe"
    prepare_ligand4_script = "C:\\Program Files (x86)\\MGLTools-1.5.7\\Lib\\site-packages\\AutoDockTools\\Utilities24\\prepare_ligand4.py"
    
    cmd2 = [
        mgltools_python,
        prepare_ligand4_script,
        "-l", temp_pdb,
        "-o", output_pdbqt,
        "-A", "hydrogens"  # Add hydrogens
    ]
    print("[INFO] Running prepare_ligand4.py:", " ".join(cmd2), file=sys.stderr)
    result2 = subprocess.run(cmd2, capture_output=True, timeout=120)
    
    # Clean up temporary files
    os.remove(temp_smi)
    os.remove(temp_pdb)
    
    if result2.returncode == 0 and os.path.exists(output_pdbqt):
        print("[INFO] PDBQT created successfully:", output_pdbqt, file=sys.stderr)
        return True, None
    else:
        print("[ERROR] prepare_ligand4.py failed:", result2.stderr.decode(), file=sys.stderr)
        return False, result2.stderr.decode()

def pdb_to_pdbqt(input_pdb, output_pdbqt, obabel_path):
    # Use MGLTools prepare_ligand4.py for PDB to PDBQT conversion
    mgltools_python = "C:\\Program Files (x86)\\MGLTools-1.5.7\\python.exe"
    prepare_ligand4_script = "C:\\Program Files (x86)\\MGLTools-1.5.7\\Lib\\site-packages\\AutoDockTools\\Utilities24\\prepare_ligand4.py"
    
    cmd = [
        mgltools_python,
        prepare_ligand4_script,
        "-l", input_pdb,
        "-o", output_pdbqt,
        "-A", "hydrogens"  # Add hydrogens
    ]
    print("[INFO] Running prepare_ligand4.py:", " ".join(cmd), file=sys.stderr)
    result = subprocess.run(cmd, capture_output=True)
    if result.returncode == 0 and os.path.exists(output_pdbqt):
        print("[INFO] PDBQT created successfully:", output_pdbqt, file=sys.stderr)
        return True, None
    else:
        print("[ERROR] prepare_ligand4.py failed:", result.stderr.decode(), file=sys.stderr)
        return False, result.stderr.decode()

def main():
    parser = argparse.ArgumentParser(description="Ligand preparation: SMILES/PDB to PDBQT using MGLTools prepare_ligand4.py")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--smiles', type=str, help='Input SMILES string')
    group.add_argument('--pdb', type=str, help='Input PDB file')
    parser.add_argument('--ligand-name', type=str, default='ligand', help='Ligand name')
    parser.add_argument('--output', type=str, required=True, help='Output PDBQT file')
    parser.add_argument('--obabel-path', type=str, required=True, help='Path to obabel executable (from MGLTools)')
    args = parser.parse_args()
    
    try:
        if args.smiles:
            success, err = smiles_to_pdbqt(args.smiles, args.ligand_name, args.output, args.obabel_path)
        else:
            success, err = pdb_to_pdbqt(args.pdb, args.output, args.obabel_path)

        if success:
            print(json.dumps({"status": "success", "output_file": args.output}))
            sys.exit(0)
        else:
            print(json.dumps({"status": "error", "error": err}))
            sys.exit(1)
    except Exception as e:
        print(json.dumps({"status": "error", "error": str(e)}))
        sys.exit(1)

if __name__ == "__main__":
    main()
