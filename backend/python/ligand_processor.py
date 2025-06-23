#!/usr/bin/env python2
"""
Ligand processor: prepares ligand using MGLTools prepare_ligand4.py, starting from a PDB file (recommended, e.g. from RDKit) or, as a fallback, from a SMILES string (using OpenBabel for PDB generation).
- Main path: PDB (from RDKit) to PDBQT using prepare_ligand4.py (MGLTools Python).
- Fallback: SMILES to PDB (OpenBabel), then to PDBQT.
- Always adds hydrogens.
- Outputs JSON result to stdout.
"""
import sys
import json
import os
import argparse
import subprocess

def smiles_to_pdbqt(smiles, ligand_name, output_pdbqt, obabel_path):
    temp_smi = "{0}_temp.smi".format(ligand_name)
    temp_pdb = "{0}_temp.pdb".format(ligand_name)
    with open(temp_smi, 'w') as f:
        f.write("{0} {1}\n".format(smiles, ligand_name))
    # Step 1: SMILES to PDB with hydrogens using OpenBabel
    cmd1 = [
        obabel_path,
        "-i", "smi", temp_smi,
        "-o", "pdb", "-O", temp_pdb,
        "--gen3d", "-h"
    ]
    sys.stderr.write("[INFO] Running OpenBabel (SMILES to PDB): %s\n" % " ".join(cmd1))
    result1 = subprocess.Popen(cmd1, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    out1, err1 = result1.communicate()
    if result1.returncode != 0 or not os.path.exists(temp_pdb):
        sys.stderr.write("[ERROR] OpenBabel SMILES to PDB failed: %s\n" % err1)
        os.remove(temp_smi)
        return False, err1
    # Step 2: Use MGLTools prepare_ligand4.py to generate PDBQT
    mgltools_python = "C:\\Program Files (x86)\\MGLTools-1.5.7\\python.exe"
    prepare_ligand4_script = "C:\\Program Files (x86)\\MGLTools-1.5.7\\Lib\\site-packages\\AutoDockTools\\Utilities24\\prepare_ligand4.py"
    cmd2 = [
        mgltools_python,
        prepare_ligand4_script,
        "-l", temp_pdb,
        "-o", output_pdbqt,
        "-A", "hydrogens"
    ]
    sys.stderr.write("[INFO] Running prepare_ligand4.py: %s\n" % " ".join(cmd2))
    result2 = subprocess.Popen(cmd2, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    out2, err2 = result2.communicate()
    os.remove(temp_smi)
    os.remove(temp_pdb)
    if result2.returncode == 0 and os.path.exists(output_pdbqt):
        sys.stderr.write("[INFO] PDBQT created successfully: %s\n" % output_pdbqt)
        return True, None
    else:
        sys.stderr.write("[ERROR] prepare_ligand4.py failed: %s\n" % err2)
        return False, err2

def pdb_to_pdbqt(input_pdb, output_pdbqt, obabel_path):
    mgltools_python = "C:\\Program Files (x86)\\MGLTools-1.5.7\\python.exe"
    prepare_ligand4_script = "C:\\Program Files (x86)\\MGLTools-1.5.7\\Lib\\site-packages\\AutoDockTools\\Utilities24\\prepare_ligand4.py"
    cmd = [
        mgltools_python,
        prepare_ligand4_script,
        "-l", input_pdb,
        "-o", output_pdbqt,
        "-A", "hydrogens"
    ]
    sys.stderr.write("[INFO] Running prepare_ligand4.py: %s\n" % " ".join(cmd))
    result = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    out, err = result.communicate()
    if result.returncode == 0 and os.path.exists(output_pdbqt):
        sys.stderr.write("[INFO] PDBQT created successfully: %s\n" % output_pdbqt)
        return True, None
    else:
        sys.stderr.write("[ERROR] prepare_ligand4.py failed: %s\n" % err)
        return False, err

def main():
    parser = argparse.ArgumentParser(description="Ligand preparation: PDB (recommended) or SMILES to PDBQT using MGLTools prepare_ligand4.py")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--smiles', type=str, help='Input SMILES string (fallback, uses OpenBabel)')
    group.add_argument('--pdb', type=str, help='Input PDB file (recommended, e.g. from RDKit)')
    parser.add_argument('--ligand-name', type=str, default='ligand', help='Ligand name')
    parser.add_argument('--output', type=str, required=True, help='Output PDBQT file')
    parser.add_argument('--obabel-path', type=str, required=True, help='Path to obabel executable (from MGLTools)')
    args = parser.parse_args()
    try:
        if args.pdb:
            if not os.path.exists(args.pdb):
                raise Exception('Input PDB file does not exist: %s' % args.pdb)
            success, err = pdb_to_pdbqt(args.pdb, args.output, args.obabel_path)
        else:
            success, err = smiles_to_pdbqt(args.smiles, args.ligand_name, args.output, args.obabel_path)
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
