from __future__ import with_statement
import os
import sys
import json
import urllib.request
import urllib.error
import subprocess
import shutil
from datetime import datetime

# --- Configuration ---
JAVA_HOME = os.getenv('JAVA_HOME', r"C:\Program Files\Eclipse Adoptium\jdk-17.0.15.6-hotspot")
if JAVA_HOME and os.path.exists(JAVA_HOME):
    JAVA_BIN = os.path.join(JAVA_HOME, 'bin', 'java.exe')
else:
    JAVA_BIN = 'java' # Fallback to java in PATH

P2RANK_HOME = os.getenv('P2RANK_HOME', r"C:\Users\mukes\p2rank_2.5")
P2RANK_JAR = os.path.join(P2RANK_HOME, 'bin', 'p2rank.jar')
P2RANK_LIB = os.path.join(P2RANK_HOME, 'bin', 'lib', '*')

P2RANK_CMD = [
    JAVA_BIN,
    '-cp',
    P2RANK_JAR + os.pathsep + P2RANK_LIB,
    'cz.siret.prank.program.Main',
    'predict'
]

# --- Utility Functions ---
def log_stderr(message):
    """Writes a message to stderr."""
    sys.stderr.write(str(message) + '\n')
    sys.stderr.flush()

def download_pdb(pdb_id, output_path):
    """Download PDB file from RCSB PDB."""
    url = "https://files.rcsb.org/download/{0}.pdb".format(pdb_id.upper())
    try:
        response = urllib.request.urlopen(url, timeout=60)
        if response.getcode() == 200:
            with open(output_path, 'w') as f:
                f.write(response.read().decode('utf-8'))
            log_stderr("Successfully downloaded PDB structure for {0}".format(pdb_id))
            return True
        else:
            log_stderr("Failed to download PDB structure for {0}: HTTP {1}".format(pdb_id, response.getcode()))
            return False
    except urllib.error.HTTPError as e:
        log_stderr("Failed to download PDB structure for {0}: HTTP {1}".format(pdb_id, e.code))
        return False
    except Exception as e:
        log_stderr("Error downloading PDB structure for {0}: {1}".format(pdb_id, str(e)))
        return False

def download_alphafold_pdb(uniprot_id, output_path):
    """Download PDB file from AlphaFold DB."""
    url = "https://alphafold.ebi.ac.uk/files/AF-{0}-F1-model_v4.pdb".format(uniprot_id)
    try:
        response = urllib.request.urlopen(url, timeout=60)
        if response.getcode() == 200:
            with open(output_path, 'w') as f:
                f.write(response.read().decode('utf-8'))
            log_stderr("Successfully downloaded AlphaFold structure for {0}".format(uniprot_id))
            return True
        else:
            log_stderr("Failed to download AlphaFold structure for {0}: HTTP {1}".format(uniprot_id, response.getcode()))
            return False
    except urllib.error.HTTPError as e:
        log_stderr("Failed to download AlphaFold structure for {0}: HTTP {1}".format(uniprot_id, e.code))
        return False
    except Exception as e:
        log_stderr("Error downloading AlphaFold structure for {0}: {1}".format(uniprot_id, str(e)))
        return False

def fetch_uniprot_sequence(uniprot_id):
    """Fetch protein sequence from UniProt API."""
    url = "https://rest.uniprot.org/uniprotkb/{0}.fasta".format(uniprot_id)
    try:
        response = urllib.request.urlopen(url, timeout=30)
        if response.getcode() == 200:
            lines = response.read().decode('utf-8').strip().split('\n')
            if len(lines) > 1:
                return ''.join(lines[1:])
            else:
                log_stderr("UniProt FASTA format for {0} is unexpected.".format(uniprot_id))
                return None
        else:
            log_stderr("Failed to fetch UniProt sequence for {0}: HTTP {1}".format(uniprot_id, response.getcode()))
            return None
    except urllib.error.HTTPError as e:
        log_stderr("Failed to fetch UniProt sequence for {0}: HTTP {1}".format(uniprot_id, e.code))
        return None
    except Exception as e:
        log_stderr("Error fetching UniProt sequence for {0}: {1}".format(uniprot_id, str(e)))
        return None

def run_p2rank(pdb_path, output_dir):
    """Run P2Rank pocket detection on a PDB file."""
    if not os.path.exists(output_dir):
        os.makedirs(output_dir)
    
    cmd = P2RANK_CMD + ['-f', pdb_path, '-o', output_dir]
    
    process = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    stdout, stderr = process.communicate()

    if process.returncode != 0:
        return {'status': 'error', 'error': stderr}
    
    base = os.path.splitext(os.path.basename(pdb_path))[0]
    pred_csv = os.path.join(output_dir, "{0}.pdb_predictions.csv".format(base))
    pockets = []
    
    if os.path.exists(pred_csv):
        with open(pred_csv) as f:
            header = f.readline().strip().split(',')
            for line in f:
                parts = line.strip().split(',')
                if len(parts) == len(header):
                    pockets.append({
                        'id': parts[0],
                        'rank': int(parts[1]),
                        'score': float(parts[2]),
                        'center': {'x': float(parts[6]), 'y': float(parts[7]), 'z': float(parts[8])},
                        'size': {'x': 20.0, 'y': 20.0, 'z': 20.0},  # Default size
                        'residues': parts[10].split() if len(parts) > 10 and parts[10] else [],
                    })
    
    return {'status': 'success', 'pockets': pockets}

def prepare_protein_with_autodocktools(input_pdb, output_pdbqt):
    """Prepare protein using AutoDockTools by calling the prepare_receptor4.py script."""
    try:
        mgltools_python = r"C:\Program Files (x86)\MGLTools-1.5.7\python.exe"
        prepare_receptor_script = r"C:\Program Files (x86)\MGLTools-1.5.7\Lib\site-packages\AutoDockTools\Utilities24\prepare_receptor4.py"

        if not os.path.exists(mgltools_python):
            raise Exception("MGLTools python executable not found at: " + mgltools_python)
        if not os.path.exists(prepare_receptor_script):
            raise Exception("prepare_receptor4.py script not found at: " + prepare_receptor_script)

        cmd = [
            mgltools_python,
            prepare_receptor_script,
            '-r', input_pdb,
            '-o', output_pdbqt,
            '-A', 'checkhydrogens'  # Add hydrogens, merge non-polar H, add Gasteiger charges
        ]
        
        process = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        stdout, stderr = process.communicate()

        # Decode bytes to str for Python 3
        if isinstance(stdout, bytes):
            stdout = stdout.decode('utf-8', errors='replace')
        if isinstance(stderr, bytes):
            stderr = stderr.decode('utf-8', errors='replace')

        if process.returncode != 0:
            error_message = "prepare_receptor4.py failed.\n"
            error_message += "STDOUT: " + stdout + "\n"
            error_message += "STDERR: " + stderr
            raise Exception(error_message)

        if not os.path.exists(output_pdbqt) or os.path.getsize(output_pdbqt) == 0:
            error_message = "PDBQT file was not created or is empty after running prepare_receptor4.py.\n"
            error_message += "STDOUT: " + stdout + "\n"
            error_message += "STDERR: " + stderr
            raise Exception(error_message)
        
        return True
    except Exception as e:
        log_stderr("Error in protein preparation: {0}".format(str(e)))
        import traceback
        traceback.print_exc(file=sys.stderr)
        return False

def main():
    """Main function to process proteins."""
    try:
        input_data = json.loads(sys.stdin.read())
        protein = input_data.get('protein_data', {})
        settings = input_data.get('preparation_settings', {})
        
        protein_id = protein.get('id')
        pdb_id = protein.get('pdb_id')
        uniprot_id = protein.get('uniprot_id')
        sequence = protein.get('sequence')
        
        log_stderr("Processing protein {0}: PDB={1}, UniProt={2}".format(protein_id, pdb_id, uniprot_id))
        
        # Correctly join paths for backend directory structure
        backend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
        base_dir = os.path.join(backend_dir, 'prepared_protein', protein_id)
        pdb_dir = os.path.join(base_dir, 'pdb')
        pdbqt_dir = os.path.join(base_dir, 'pdbqt')

        if not os.path.exists(pdb_dir):
            os.makedirs(pdb_dir)
        if not os.path.exists(pdbqt_dir):
            os.makedirs(pdbqt_dir)
        
        downloaded_pdb = os.path.join(pdb_dir, "{0}_source.pdb".format(protein_id))
        input_pdb = os.path.join(pdb_dir, "{0}_input.pdb".format(protein_id))
        prepared_pdbqt = os.path.join(pdbqt_dir, "{0}_prepared.pdbqt".format(protein_id))
        
        structure_obtained = False
        if pdb_id:
            log_stderr("Attempting to download PDB structure for {0}".format(pdb_id))
            if download_pdb(pdb_id, downloaded_pdb):
                shutil.copy2(downloaded_pdb, input_pdb)
                structure_obtained = True
        
        if not structure_obtained and uniprot_id:
            log_stderr("Attempting to download AlphaFold structure for {0}".format(uniprot_id))
            if download_alphafold_pdb(uniprot_id, downloaded_pdb):
                shutil.copy2(downloaded_pdb, input_pdb)
                structure_obtained = True
        
        if not structure_obtained and sequence:
            log_stderr("Using provided sequence")
            with open(input_pdb, 'w') as f:
                f.write(sequence)
            structure_obtained = True
        
        if not structure_obtained and uniprot_id:
            log_stderr("Attempting to fetch sequence from UniProt for {0}".format(uniprot_id))
            fetched_sequence = fetch_uniprot_sequence(uniprot_id)
            if fetched_sequence:
                # This is a fallback and might not be a real PDB, just a sequence file
                with open(input_pdb, 'w') as f:
                    f.write(fetched_sequence)
                structure_obtained = True
        
        if not structure_obtained:
            raise Exception("Could not obtain protein structure or sequence. Tried PDB ID: {0}, UniProt ID: {1}".format(pdb_id, uniprot_id))
        
        prepared_pdb = os.path.join(pdb_dir, f"{protein_id}_prepared.pdb")
        # Run prepare_receptor4.py to generate PDBQT
        if not prepare_protein_with_autodocktools(input_pdb, prepared_pdbqt):
            raise Exception("Protein preparation with AutoDockTools failed")
        # Use OpenBabel from MGLTools installation
        obabel_path = r"C:\Program Files (x86)\MGLTools-1.5.7\OpenBabel-2.3.2\obabel.exe"
        obabel_cmd = [obabel_path, '-ipdbqt', prepared_pdbqt, '-opdb', '-O', prepared_pdb, '-h']
        obabel_proc = subprocess.Popen(obabel_cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        obabel_out, obabel_err = obabel_proc.communicate()
        if obabel_proc.returncode != 0 or not os.path.exists(prepared_pdb):
            log_stderr(f"OpenBabel failed to generate prepared PDB: {obabel_err}")
            raise Exception(f"OpenBabel failed to generate prepared PDB: {obabel_err}")
        # Run P2Rank on the prepared PDB (with hydrogens)
        p2rank_dir = os.path.join(pdb_dir, 'p2rank_output')
        p2rank_result = run_p2rank(prepared_pdb, p2rank_dir)
        if p2rank_result['status'] == 'error':
            raise Exception(f"P2Rank failed: {p2rank_result['error']}")
        pockets = p2rank_result.get('pockets', [])
        mean_score = sum(p['score'] for p in pockets) / len(pockets) if pockets else 0
        result = {
            "status": "success",
            "protein_id": protein_id,
            "prepared_files": {
                "pdb": os.path.relpath(prepared_pdb, backend_dir),
                "pdbqt": os.path.relpath(prepared_pdbqt, backend_dir)
            },
            "preparation_settings": settings,
            "pockets": pockets,
            "p2rank_output_path": os.path.relpath(p2rank_dir, backend_dir),
            "p2rank_status": "completed",
            "p2rank_pocket_count": len(pockets),
            "p2rank_mean_score": round(mean_score, 3)
        }
        print(json.dumps(result, indent=2))
        
    except Exception as e:
        log_stderr(str(e))
        error_result = {
            "status": "error",
            "error": str(e),
        }
        print(json.dumps(error_result, indent=2))
        sys.exit(1)

if __name__ == "__main__":
    main()