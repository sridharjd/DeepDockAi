#!/usr/bin/env python3
"""
Ligand processor: prepares ligand using OpenBabel (no RDKit).
- Step 1: OpenBabel SMILES → 3D PDB (with hydrogens, minimization)
- Step 2: MGLTools prepare_ligand4.py to PDBQT (preferred for robust atom typing and connectivity)
- Outputs JSON result to stdout (including paths to PDB and PDBQT)
"""
import sys
import json
import os
import argparse
import subprocess
import traceback

def run_subprocess(cmd, input_str=None, cwd=None):
    try:
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, cwd=cwd)
        out, err = proc.communicate(input=input_str.encode('utf-8') if input_str else None)
        return proc.returncode, out, err
    except Exception as e:
        return 1, '', str(e)

def main():
    try:
        parser = argparse.ArgumentParser(description="Ligand preparation: OpenBabel + MGLTools")
        group = parser.add_mutually_exclusive_group(required=True)
        group.add_argument('--smiles', type=str, help='Input SMILES string')
        group.add_argument('--input-pdb', type=str, help='Input PDB file (skip OpenBabel)')
        parser.add_argument('--ligand-name', type=str, default='ligand', help='Ligand name')
        parser.add_argument('--output-pdb', type=str, required=True, help='Output PDB file')
        parser.add_argument('--output-pdbqt', type=str, required=True, help='Output PDBQT file')
        parser.add_argument('--obabel-path', type=str, required=True, help='Path to obabel executable')
        args = parser.parse_args()
    
        smiles = args.smiles
        input_pdb = args.input_pdb
        ligand_name = args.ligand_name
        output_pdb = args.output_pdb
        output_pdbqt = args.output_pdbqt
        obabel_path = args.obabel_path

        out_dir = os.path.dirname(os.path.abspath(output_pdb))
        if out_dir and not os.path.exists(out_dir):
            os.makedirs(out_dir)

        if smiles:
            # Step 1: OpenBabel SMILES → 3D SDF (with hydrogens, minimization)
            sdf_file = os.path.splitext(output_pdb)[0] + '.sdf'
            obabel_sdf_cmd = [
                obabel_path,
                '-i', 'smi', '-',
                '-o', 'sdf', '-O', sdf_file,
                '--gen3d', '-h', '--minimize', '--ff', 'MMFF94'
            ]
            obabel_input = f"{smiles} {ligand_name}\n"
            print(f"[DEBUG] Running OpenBabel for SDF: {' '.join(obabel_sdf_cmd)}", file=sys.stderr)
            code, out, err = run_subprocess(obabel_sdf_cmd, input_str=obabel_input)
            print(f"[DEBUG] OpenBabel SDF STDOUT: {out}", file=sys.stderr)
            print(f"[DEBUG] OpenBabel SDF STDERR: {err}", file=sys.stderr)
            if not os.path.exists(sdf_file):
                print(f"[ERROR] OpenBabel did not create the SDF file: {sdf_file}", file=sys.stderr)
                print(f"[ERROR] Directory contents:", file=sys.stderr)
                for fname in os.listdir(os.path.dirname(sdf_file)):
                    print(f"  - {fname}", file=sys.stderr)
                raise Exception(f"OpenBabel did not create the SDF file: {sdf_file}")
            if code != 0:
                raise Exception(f"OpenBabel failed to generate SDF: {err}")
            # Step 2: OpenBabel SDF → PDB (with bond orders)
            obabel_pdb_cmd = [
                obabel_path,
                '-i', 'sdf', sdf_file,
                '-o', 'pdb', '-O', output_pdb,
                '--addbondorders'
            ]
            print(f"[DEBUG] Running OpenBabel for PDB (from SDF): {' '.join(obabel_pdb_cmd)}", file=sys.stderr)
            code, out, err = run_subprocess(obabel_pdb_cmd)
            print(f"[DEBUG] OpenBabel PDB (from SDF) STDOUT: {out}", file=sys.stderr)
            print(f"[DEBUG] OpenBabel PDB (from SDF) STDERR: {err}", file=sys.stderr)
            if not os.path.exists(output_pdb):
                print(f"[ERROR] OpenBabel did not create the PDB file: {output_pdb}", file=sys.stderr)
                print(f"[ERROR] Directory contents:", file=sys.stderr)
                for fname in os.listdir(os.path.dirname(output_pdb)):
                    print(f"  - {fname}", file=sys.stderr)
                raise Exception(f"OpenBabel did not create the PDB file: {output_pdb}")
            if code != 0:
                raise Exception(f"OpenBabel failed to generate PDB from SDF: {err}")
            # Print directory contents before running MGLTools
            print(f"[DEBUG] Directory contents before MGLTools:", file=sys.stderr)
            for fname in os.listdir(os.path.dirname(output_pdb)):
                print(f"  - {fname}", file=sys.stderr)
        elif input_pdb:
            # Copy input PDB to output_pdb if different
            if os.path.abspath(input_pdb) != os.path.abspath(output_pdb):
                import shutil
                shutil.copyfile(input_pdb, output_pdb)
            print(f"[DEBUG] Using provided PDB as input: {input_pdb}", file=sys.stderr)
            print(f"[DEBUG] Output PDB: {output_pdb}", file=sys.stderr)
            print(f"[DEBUG] Directory contents before MGLTools:", file=sys.stderr)
            for fname in os.listdir(os.path.dirname(output_pdb)):
                print(f"  - {fname}", file=sys.stderr)

        # Step 2: MGLTools prepare_ligand4.py to PDBQT (preferred for robust atom typing and connectivity)
        mgltools_python = r"C:\Program Files (x86)\MGLTools-1.5.7\python.exe"
        prepare_ligand4_script = r"C:\Program Files (x86)\MGLTools-1.5.7\Lib\site-packages\AutoDockTools\Utilities24\prepare_ligand4.py"
        mgltools_dir = os.path.dirname(output_pdb)
        mgltools_input_pdb = os.path.basename(output_pdb).replace('\\', '/')
        mgltools_output_pdbqt = os.path.basename(output_pdbqt).replace('\\', '/')
        print(f"[DEBUG] MGLTools input PDB (filename only): {mgltools_input_pdb}", file=sys.stderr)
        print(f"[DEBUG] MGLTools output PDBQT (filename only): {mgltools_output_pdbqt}", file=sys.stderr)
        print(f"[DEBUG] MGLTools working directory: {mgltools_dir}", file=sys.stderr)
        mgltools_cmd = [
            mgltools_python,
            prepare_ligand4_script,
            '-l', mgltools_input_pdb,
            '-o', mgltools_output_pdbqt,
            '-A', 'hydrogens'
        ]
        print(f"[DEBUG] Running MGLTools prepare_ligand4.py: {' '.join(mgltools_cmd)}", file=sys.stderr)
        code, out, err = run_subprocess(mgltools_cmd, cwd=mgltools_dir)
        print(f"[DEBUG] MGLTools prepare_ligand4.py STDOUT: {out}", file=sys.stderr)
        print(f"[DEBUG] MGLTools prepare_ligand4.py STDERR: {err}", file=sys.stderr)
        if code != 0 or not os.path.exists(output_pdbqt):
            raise Exception(f"MGLTools prepare_ligand4.py failed to generate PDBQT: {err}")

        # Output JSON for database
        backend_root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
        result = {
            'status': 'success',
            'output_pdb': os.path.relpath(output_pdb, backend_root),
            'output_pdbqt': os.path.relpath(output_pdbqt, backend_root),
            'error': None
        }
        print(json.dumps(result))
        # Checklist log
        print("[CHECKLIST] Ligand Preparation Steps:", file=sys.stderr)
        if smiles:
            print("  [x] 3D structure generated (OpenBabel --gen3d --minimize --ff MMFF94)", file=sys.stderr)
            print("  [x] Hydrogens added (OpenBabel -h)", file=sys.stderr)
            print("  [x] SDF intermediate used for bond orders/aromaticity", file=sys.stderr)
            print("  [x] PDB generated from SDF with bond orders (OpenBabel --addbondorders)", file=sys.stderr)
        else:
            print("  [x] 3D structure provided as PDB", file=sys.stderr)
            print("  [x] Hydrogens: as in input PDB", file=sys.stderr)
        print("  [x] Bond orders/fragmentation/atom typing (MGLTools prepare_ligand4.py)", file=sys.stderr)
        print(f"  [x] PDB output: {output_pdb}", file=sys.stderr)
        print(f"  [x] PDBQT output: {output_pdbqt}", file=sys.stderr)
        print("  [x] Debug output for every step", file=sys.stderr)
        print("[DEBUG] Ligand processor reached end of script, exiting now.", file=sys.stderr)
        sys.exit(0)
        # Fallback forced exit in case sys.exit does not terminate
        os._exit(0)
    except Exception as e:
        print(json.dumps({'status': 'error', 'output_pdb': None, 'output_pdbqt': None, 'error': str(e), 'traceback': traceback.format_exc()}))
        sys.exit(1)

if __name__ == "__main__":
    main()
