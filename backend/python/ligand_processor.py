# #!/usr/bin/env python3
# """
# Ligand processor: prepares ligand using OpenBabel and MGLTools.
# - Step 1: OpenBabel SMILES -> 3D PDB (with hydrogens, minimization)
# - Step 2: MGLTools prepare_ligand4.py -> PDBQT (for robust atom typing)
# - Outputs JSON result to stdout.
# """
# import sys
# import json
# import os
# import argparse
# import subprocess
# import traceback

# def run_subprocess(cmd, input_str=None, cwd=None):
#     """Executes a subprocess and returns its exit code, stdout, and stderr."""
#     try:
#         proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, cwd=cwd)
#         out, err = proc.communicate(input=input_str)
#         return proc.returncode, out, err
#     except Exception as e:
#         return 1, '', str(e)

# def main():
#     """Main execution function."""
#     try:
#         # --- Environment Variable Configuration ---
#         # Get required paths from environment variables
#         obabel_path = os.getenv('OBABEL_PATH')
#         mgltools_python = os.getenv('MGLTOOLS_PYTHON_PATH')
#         prepare_ligand4_script = os.getenv('PREPARE_LIGAND4_SCRIPT_PATH')

#         # Validate that all required paths are set
#         if not all([obabel_path, mgltools_python, prepare_ligand4_script]):
#             missing = [
#                 var for var, path in {
#                     'OBABEL_PATH': obabel_path,
#                     'MGLTOOLS_PYTHON_PATH': mgltools_python,
#                     'PREPARE_LIGAND4_SCRIPT_PATH': prepare_ligand4_script
#                 }.items() if not path
#             ]
#             raise EnvironmentError(f"Missing required environment variables: {', '.join(missing)}")
#         # --- End Configuration ---

#         parser = argparse.ArgumentParser(description="Ligand preparation: OpenBabel + MGLTools")
#         group = parser.add_mutually_exclusive_group(required=True)
#         group.add_argument('--smiles', type=str, help='Input SMILES string')
#         group.add_argument('--input-pdb', type=str, help='Input PDB file (skip OpenBabel)')
#         parser.add_argument('--ligand-name', type=str, default='ligand', help='Ligand name')
#         parser.add_argument('--output-pdb', type=str, required=True, help='Output PDB file')
#         parser.add_argument('--output-pdbqt', type=str, required=True, help='Output PDBQT file')
#         args = parser.parse_args()
    
#         smiles = args.smiles
#         input_pdb = args.input_pdb
#         ligand_name = args.ligand_name
#         output_pdb = args.output_pdb
#         output_pdbqt = args.output_pdbqt

#         out_dir = os.path.dirname(os.path.abspath(output_pdb))
#         if out_dir and not os.path.exists(out_dir):
#             os.makedirs(out_dir)

#         if smiles:
#             # Step 1: OpenBabel SMILES -> 3D SDF (with hydrogens, minimization)
#             sdf_file = os.path.splitext(output_pdb)[0] + '.sdf'
#             obabel_sdf_cmd = [
#                 obabel_path,
#                 '-i', 'smi', '-',
#                 '-o', 'sdf', '-O', sdf_file,
#                 '--gen3d', '-h', '--minimize', '--ff', 'MMFF94'
#             ]
#             obabel_input = f"{smiles} {ligand_name}\n"
#             print(f"[DEBUG] Running OpenBabel for SDF: {' '.join(obabel_sdf_cmd)}", file=sys.stderr)
#             code, out, err = run_subprocess(obabel_sdf_cmd, input_str=obabel_input)
#             print(f"[DEBUG] OpenBabel SDF STDOUT: {out}", file=sys.stderr)
#             print(f"[DEBUG] OpenBabel SDF STDERR: {err}", file=sys.stderr)
#             if not os.path.exists(sdf_file) or code != 0:
#                 raise Exception(f"OpenBabel failed to generate SDF: {err}")

#             # Step 2: OpenBabel SDF -> PDB (with bond orders)
#             obabel_pdb_cmd = [
#                 obabel_path,
#                 '-i', 'sdf', sdf_file,
#                 '-o', 'pdb', '-O', output_pdb,
#                 '--addbondorders'
#             ]
#             print(f"[DEBUG] Running OpenBabel for PDB (from SDF): {' '.join(obabel_pdb_cmd)}", file=sys.stderr)
#             code, out, err = run_subprocess(obabel_pdb_cmd)
#             print(f"[DEBUG] OpenBabel PDB (from SDF) STDOUT: {out}", file=sys.stderr)
#             print(f"[DEBUG] OpenBabel PDB (from SDF) STDERR: {err}", file=sys.stderr)
#             if not os.path.exists(output_pdb) or code != 0:
#                 raise Exception(f"OpenBabel failed to generate PDB from SDF: {err}")
        
#         elif input_pdb:
#             # Copy input PDB to output_pdb if different
#             if os.path.abspath(input_pdb) != os.path.abspath(output_pdb):
#                 import shutil
#                 shutil.copyfile(input_pdb, output_pdb)
#             print(f"[DEBUG] Using provided PDB as input: {input_pdb}", file=sys.stderr)

#         # Step 3: MGLTools prepare_ligand4.py -> PDBQT
#         mgltools_dir = os.path.dirname(output_pdb)
#         mgltools_input_pdb = os.path.basename(output_pdb)
#         mgltools_output_pdbqt = os.path.basename(output_pdbqt)
        
#         mgltools_cmd = [
#             mgltools_python,
#             prepare_ligand4_script,
#             '-l', mgltools_input_pdb,
#             '-o', mgltools_output_pdbqt,
#             '-A', 'hydrogens'
#         ]
#         print(f"[DEBUG] Running MGLTools prepare_ligand4.py: {' '.join(mgltools_cmd)} in {mgltools_dir}", file=sys.stderr)
#         code, out, err = run_subprocess(mgltools_cmd, cwd=mgltools_dir)
#         print(f"[DEBUG] MGLTools prepare_ligand4.py STDOUT: {out}", file=sys.stderr)
#         print(f"[DEBUG] MGLTools prepare_ligand4.py STDERR: {err}", file=sys.stderr)
#         if code != 0 or not os.path.exists(output_pdbqt):
#             raise Exception(f"MGLTools prepare_ligand4.py failed to generate PDBQT: {err}")

#         # Output JSON for database
#         backend_root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
#         result = {
#             'status': 'success',
#             'output_pdb': os.path.relpath(output_pdb, backend_root).replace('\\', '/'),
#             'output_pdbqt': os.path.relpath(output_pdbqt, backend_root).replace('\\', '/'),
#             'error': None
#         }
#         print(json.dumps(result))
#         sys.exit(0)

#     except Exception as e:
#         print(json.dumps({'status': 'error', 'output_pdb': None, 'output_pdbqt': None, 'error': str(e), 'traceback': traceback.format_exc()}))
#         sys.exit(1)

# if __name__ == "__main__":
#     main()


#!/usr/bin/env python3
"""
Ligand processor: prepares ligand using OpenBabel and MGLTools.
- Step 1: OpenBabel SMILES -> 3D PDB (with hydrogens, minimization)
- Step 2: MGLTools prepare_ligand4.py -> PDBQT (for robust atom typing)
- Outputs JSON result to stdout.
"""
import sys
import json
import os
import argparse
import subprocess
import traceback

def run_subprocess(cmd, input_str=None, cwd=None):
    """Executes a subprocess and returns its exit code, stdout, and stderr."""
    try:
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, cwd=cwd)
        out, err = proc.communicate(input=input_str)
        return proc.returncode, out, err
    except Exception as e:
        return 1, '', str(e)

def main():
    """Main execution function."""
    try:
        # --- Environment Variable Configuration ---
        # Get required paths from environment variables
        env_obabel_path = os.getenv('OBABEL_PATH')
        mgltools_python = os.getenv('MGLTOOLS_PYTHON_PATH')
        prepare_ligand4_script = os.getenv('PREPARE_LIGAND4_SCRIPT_PATH')

        # Validate that required paths are set
        missing = []
        if not mgltools_python:
            missing.append('MGLTOOLS_PYTHON_PATH')
        if not prepare_ligand4_script:
            missing.append('PREPARE_LIGAND4_SCRIPT_PATH')

        # --- Argument Parsing ---
        parser = argparse.ArgumentParser(description="Ligand preparation: OpenBabel + MGLTools")
        group = parser.add_mutually_exclusive_group(required=True)
        group.add_argument('--smiles', type=str, help='Input SMILES string')
        group.add_argument('--input-pdb', type=str, help='Input PDB file (skip OpenBabel)')
        parser.add_argument('--ligand-name', type=str, default='ligand', help='Ligand name')
        parser.add_argument('--output-pdb', type=str, required=True, help='Output PDB file')
        parser.add_argument('--output-pdbqt', type=str, required=True, help='Output PDBQT file')
        parser.add_argument('--obabel-path', type=str, help='Path to obabel executable (optional, overrides OBABEL_PATH)')

        args = parser.parse_args()

        # Resolve obabel path: CLI arg > env var
        obabel_path = args.obabel_path or env_obabel_path
        if not obabel_path:
            missing.append('OBABEL_PATH (or --obabel-path)')
        if missing:
            raise EnvironmentError(f"Missing required environment variables or arguments: {', '.join(missing)}")

        smiles = args.smiles
        input_pdb = args.input_pdb
        ligand_name = args.ligand_name
        output_pdb = args.output_pdb
        output_pdbqt = args.output_pdbqt

        out_dir = os.path.dirname(os.path.abspath(output_pdb))
        if out_dir and not os.path.exists(out_dir):
            os.makedirs(out_dir)

        if smiles:
            # Step 1: OpenBabel SMILES -> 3D SDF (with hydrogens, minimization)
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
            if not os.path.exists(sdf_file) or code != 0:
                raise Exception(f"OpenBabel failed to generate SDF: {err}")

            # Step 2: OpenBabel SDF -> PDB (with bond orders)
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
            if not os.path.exists(output_pdb) or code != 0:
                raise Exception(f"OpenBabel failed to generate PDB from SDF: {err}")
        
        elif input_pdb:
            # Copy input PDB to output_pdb if different
            if os.path.abspath(input_pdb) != os.path.abspath(output_pdb):
                import shutil
                shutil.copyfile(input_pdb, output_pdb)
            print(f"[DEBUG] Using provided PDB as input: {input_pdb}", file=sys.stderr)

        # Step 3: MGLTools prepare_ligand4.py -> PDBQT
        mgltools_dir = os.path.dirname(output_pdb)
        mgltools_input_pdb = os.path.basename(output_pdb)
        mgltools_output_pdbqt = os.path.basename(output_pdbqt)
        
        mgltools_cmd = [
            mgltools_python,
            prepare_ligand4_script,
            '-l', mgltools_input_pdb,
            '-o', mgltools_output_pdbqt,
            '-A', 'hydrogens'
        ]
        print(f"[DEBUG] Running MGLTools prepare_ligand4.py: {' '.join(mgltools_cmd)} in {mgltools_dir}", file=sys.stderr)
        code, out, err = run_subprocess(mgltools_cmd, cwd=mgltools_dir)
        print(f"[DEBUG] MGLTools prepare_ligand4.py STDOUT: {out}", file=sys.stderr)
        print(f"[DEBUG] MGLTools prepare_ligand4.py STDERR: {err}", file=sys.stderr)
        if code != 0 or not os.path.exists(output_pdbqt):
            raise Exception(f"MGLTools prepare_ligand4.py failed to generate PDBQT: {err}")

        # Output JSON for database
        backend_root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
        result = {
            'status': 'success',
            'output_pdb': os.path.relpath(output_pdb, backend_root).replace('\\', '/'),
            'output_pdbqt': os.path.relpath(output_pdbqt, backend_root).replace('\\', '/'),
            'error': None
        }
        print(json.dumps(result))
        sys.exit(0)

    except Exception as e:
        print(json.dumps({'status': 'error', 'output_pdb': None, 'output_pdbqt': None, 'error': str(e), 'traceback': traceback.format_exc()}))
        sys.exit(1)

if __name__ == "__main__":
    main()