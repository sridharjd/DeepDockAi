# from __future__ import with_statement
# import os
# import sys
# import json
# import urllib.request
# import urllib.error
# import subprocess
# import shutil
# from datetime import datetime
# import json as pyjson
# import ssl

# # --- Utility Functions ---
# def log_stderr(message):
#     """Writes a message to stderr."""
#     sys.stderr.write(str(message) + '\n')
#     sys.stderr.flush()

# try:
#     from Bio.PDB import PDBParser, PDBIO, Select
# except ImportError:
#     log_stderr('Biopython is required for advanced PDB cleaning. Install with: conda install -c conda-forge biopython')
#     sys.exit(1)

# # Make PDBFixer optional - if not available, skip missing residue fixing
# PDBFIXER_AVAILABLE = False
# try:
#     from pdbfixer import PDBFixer
#     from openmm.app import PDBFile
#     PDBFIXER_AVAILABLE = True
# except ImportError:
#     log_stderr('PDBFixer not available - skipping missing residue fixing. Install with: conda install -c conda-forge pdbfixer openmm')
#     PDBFIXER_AVAILABLE = False

# # --- Configuration ---
# JAVA_HOME = os.getenv('JAVA_HOME', r"C:\Program Files\Eclipse Adoptium\jdk-17.0.15.6-hotspot")
# if JAVA_HOME and os.path.exists(JAVA_HOME):
#     JAVA_BIN = os.path.join(JAVA_HOME, 'bin', 'java.exe')
# else:
#     JAVA_BIN = 'java' # Fallback to java in PATH

# P2RANK_HOME = os.getenv('P2RANK_HOME', r"C:\Users\mukes\p2rank_2.5")
# P2RANK_JAR = os.path.join(P2RANK_HOME, 'bin', 'p2rank.jar')
# P2RANK_LIB = os.path.join(P2RANK_HOME, 'bin', 'lib', '*')

# P2RANK_CMD = [
#     JAVA_BIN,
#     '-cp',
#     P2RANK_JAR + os.pathsep + P2RANK_LIB,
#     'cz.siret.prank.program.Main',
#     'predict'
# ]

# def check_pdb_downloadable(pdb_id):
#     """Check via RCSB GraphQL API if the PDB entry is released and downloadable."""
#     url = "https://data.rcsb.org/graphql"
#     query = """
#     query structure($id: String!) {
#       entry(entry_id: $id) {
#         rcsb_id
#         pdbx_database_status { pdb_format_compatible }
#         rcsb_accession_info { initial_release_date }
#       }
#     }
#     """
#     variables = {"id": pdb_id.upper()}
#     data = pyjson.dumps({"query": query, "variables": variables}).encode('utf-8')
#     req = urllib.request.Request(url, data=data, headers={'Content-Type': 'application/json'})
#     try:
#         # Some environments need to ignore SSL verification
#         context = ssl._create_unverified_context()
#         with urllib.request.urlopen(req, context=context, timeout=20) as resp:
#             resp_json = pyjson.loads(resp.read().decode('utf-8'))
#             entry = resp_json.get('data', {}).get('entry')
#             if not entry:
#                 return False, "PDB ID not found in RCSB database."
#             status = entry.get('pdbx_database_status', {})
#             if not status or not status.get('pdb_format_compatible'):
#                 return False, "PDB entry exists but is not downloadable as PDB format."
#             release = entry.get('rcsb_accession_info', {}).get('initial_release_date')
#             if not release:
#                 return False, "PDB entry is not yet released."
#             return True, None
#     except Exception as e:
#         return False, f"Error checking PDB status: {e}"

# def download_pdb(pdb_id, output_path):
#     """Download PDB file from RCSB PDB."""
#     # Check if downloadable first
#     ok, warn = check_pdb_downloadable(pdb_id)
#     if not ok:
#         log_stderr(f"WARNING: {warn} Please enter a valid PDB ID or check if the structure is downloadable from RCSB.")
#         return False
#     url = "https://files.rcsb.org/download/{0}.pdb".format(pdb_id.upper())
#     try:
#         response = urllib.request.urlopen(url, timeout=60)
#         if response.getcode() == 200:
#             with open(output_path, 'w') as f:
#                 f.write(response.read().decode('utf-8'))
#             log_stderr("Successfully downloaded PDB structure for {0}".format(pdb_id))
#             return True
#         else:
#             log_stderr("Failed to download PDB structure for {0}: HTTP {1}".format(pdb_id, response.getcode()))
#             return False
#     except urllib.error.HTTPError as e:
#         log_stderr("Failed to download PDB structure for {0}: HTTP {1}".format(pdb_id, e.code))
#         return False
#     except Exception as e:
#         log_stderr("Error downloading PDB structure for {0}: {1}".format(pdb_id, str(e)))
#         return False

# def download_alphafold_pdb(uniprot_id, output_path):
#     """Download PDB file from AlphaFold DB."""
#     url = "https://alphafold.ebi.ac.uk/files/AF-{0}-F1-model_v4.pdb".format(uniprot_id)
#     try:
#         response = urllib.request.urlopen(url, timeout=60)
#         if response.getcode() == 200:
#             with open(output_path, 'w') as f:
#                 f.write(response.read().decode('utf-8'))
#             log_stderr("Successfully downloaded AlphaFold structure for {0}".format(uniprot_id))
#             return True
#         else:
#             log_stderr("Failed to download AlphaFold structure for {0}: HTTP {1}".format(uniprot_id, response.getcode()))
#             return False
#     except urllib.error.HTTPError as e:
#         log_stderr("Failed to download AlphaFold structure for {0}: HTTP {1}".format(uniprot_id, e.code))
#         return False
#     except Exception as e:
#         log_stderr("Error downloading AlphaFold structure for {0}: {1}".format(uniprot_id, str(e)))
#         return False

# def fetch_uniprot_sequence(uniprot_id):
#     """Fetch protein sequence from UniProt API."""
#     url = "https://rest.uniprot.org/uniprotkb/{0}.fasta".format(uniprot_id)
#     try:
#         response = urllib.request.urlopen(url, timeout=30)
#         if response.getcode() == 200:
#             lines = response.read().decode('utf-8').strip().split('\n')
#             if len(lines) > 1:
#                 return ''.join(lines[1:])
#             else:
#                 log_stderr("UniProt FASTA format for {0} is unexpected.".format(uniprot_id))
#                 return None
#         else:
#             log_stderr("Failed to fetch UniProt sequence for {0}: HTTP {1}".format(uniprot_id, response.getcode()))
#             return None
#     except urllib.error.HTTPError as e:
#         log_stderr("Failed to fetch UniProt sequence for {0}: HTTP {1}".format(uniprot_id, e.code))
#         return None
#     except Exception as e:
#         log_stderr("Error fetching UniProt sequence for {0}: {1}".format(uniprot_id, str(e)))
#         return None

# def run_p2rank(pdb_path, output_dir):
#     import csv
#     if not os.path.exists(output_dir):
#         os.makedirs(output_dir)
    
#     cmd = P2RANK_CMD + ['-f', pdb_path, '-o', output_dir]
    
#     process = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
#     stdout, stderr = process.communicate()

#     if process.returncode != 0:
#         return {'status': 'error', 'error': stderr}
    
#     base = os.path.splitext(os.path.basename(pdb_path))[0]
#     pred_csv = os.path.join(output_dir, "{0}.pdb_predictions.csv".format(base))
#     log_stderr(f"[DEBUG] Looking for P2Rank CSV at: {pred_csv}")
#     pockets = []
    
#     if os.path.exists(pred_csv):
#         # Read the entire file first to debug
#         with open(pred_csv, 'r') as f:
#             all_lines = f.readlines()
#         log_stderr(f"[DEBUG] CSV file has {len(all_lines)} lines")
#         log_stderr(f"[DEBUG] CSV file contents:")
#         for i, line in enumerate(all_lines):
#             log_stderr(f"[DEBUG] Line {i}: {repr(line)}")
        
#         with open(pred_csv, newline='') as f:
#             reader = csv.DictReader(f, skipinitialspace=True)
#             log_stderr(f"[DEBUG] CSV header: {reader.fieldnames}")
#             for row in reader:
#                 log_stderr(f"[DEBUG] Parsed row: {row}")
#                 try:
#                     # Strip whitespace from all values
#                     stripped_row = {k.strip(): v.strip() if v else '' for k, v in row.items()}
#                     log_stderr(f"[DEBUG] Stripped row: {stripped_row}")
#                     # Calculate pocket size from surface atom coordinates
#                     # Use the correct variable for prepared PDB path
#                     pdb_path_for_atoms = pdb_path  # already defined above in main()
#                     surf_atom_ids = [int(i) for i in stripped_row.get('surf_atom_ids', '').split() if i.isdigit()]
#                     atom_coords = []
#                     if surf_atom_ids and os.path.exists(pdb_path_for_atoms):
#                         with open(pdb_path_for_atoms, 'r') as pdbf:
#                             for line in pdbf:
#                                 if line.startswith(('ATOM', 'HETATM')):
#                                     atom_serial = int(line[6:11].strip())
#                                     if atom_serial in surf_atom_ids:
#                                         x = float(line[30:38].strip())
#                                         y = float(line[38:46].strip())
#                                         z = float(line[46:54].strip())
#                                         atom_coords.append((x, y, z))
#                     if atom_coords:
#                         min_x = min(c[0] for c in atom_coords)
#                         max_x = max(c[0] for c in atom_coords)
#                         min_y = min(c[1] for c in atom_coords)
#                         max_y = max(c[1] for c in atom_coords)
#                         min_z = min(c[2] for c in atom_coords)
#                         max_z = max(c[2] for c in atom_coords)
#                         size_x = max_x - min_x + 4.0  # add 4 Å buffer
#                         size_y = max_y - min_y + 4.0
#                         size_z = max_z - min_z + 4.0
#                         size = {'x': round(size_x, 2), 'y': round(size_y, 2), 'z': round(size_z, 2)}
#                     else:
#                         size = {'x': 20.0, 'y': 20.0, 'z': 20.0}
#                     pockets.append({
#                         'id': stripped_row.get('name', ''),
#                         'rank': int(stripped_row.get('rank', '0')),
#                         'score': float(stripped_row.get('score', '0')),
#                         'center': {
#                             'x': float(stripped_row.get('center_x', '0')),
#                             'y': float(stripped_row.get('center_y', '0')),
#                             'z': float(stripped_row.get('center_z', '0'))
#                         },
#                         'size': size,
#                         'residues': stripped_row.get('residue_ids', '').split() if stripped_row.get('residue_ids') else [],
#                         'surface_points': int(stripped_row.get('sas_points', '0')) if stripped_row.get('sas_points') else 0,
#                     })
#                     log_stderr(f"[DEBUG] Added pocket: {pockets[-1]}")
#                 except Exception as e:
#                     log_stderr(f"Error parsing pocket row: {row} ({e})")
#     else:
#         log_stderr(f"[DEBUG] P2Rank CSV not found at: {pred_csv}")
#     log_stderr(f"[DEBUG] Final pockets array: {pockets}")
#     return {'status': 'success', 'pockets': pockets}

# def prepare_protein_with_autodocktools(input_pdb, output_pdbqt, settings=None):
#     """Prepare protein using AutoDockTools by calling the prepare_receptor4.py script."""
#     try:
#         mgltools_python = r"C:\Program Files (x86)\MGLTools-1.5.7\python.exe"
#         prepare_receptor_script = r"C:\Program Files (x86)\MGLTools-1.5.7\Lib\site-packages\AutoDockTools\Utilities24\prepare_receptor4.py"

#         if not os.path.exists(mgltools_python):
#             raise Exception("MGLTools python executable not found at: " + mgltools_python)
#         if not os.path.exists(prepare_receptor_script):
#             raise Exception("prepare_receptor4.py script not found at: " + prepare_receptor_script)

#         # Build command with robust flags for accurate PDB to PDBQT conversion
#         cmd = [
#             mgltools_python,
#             prepare_receptor_script,
#             '-r', input_pdb,
#             '-o', output_pdbqt,
#             '-A', 'checkhydrogens',
#             '-w', 'remove',
#             '-e', 'remove',
#             '-U', 'nphs_lps_waters_nonstdres'
#         ]
#         log_stderr(f"Running prepare_receptor4.py with command: {' '.join(cmd)}")
        
#         process = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
#         stdout, stderr = process.communicate()

#         # Decode bytes to str for Python 3
#         if isinstance(stdout, bytes):
#             stdout = stdout.decode('utf-8', errors='replace')
#         if isinstance(stderr, bytes):
#             stderr = stderr.decode('utf-8', errors='replace')

#         if process.returncode != 0:
#             error_message = "prepare_receptor4.py failed.\n"
#             error_message += "STDOUT: " + stdout + "\n"
#             error_message += "STDERR: " + stderr
#             raise Exception(error_message)

#         if not os.path.exists(output_pdbqt) or os.path.getsize(output_pdbqt) == 0:
#             error_message = "PDBQT file was not created or is empty after running prepare_receptor4.py.\n"
#             error_message += "STDOUT: " + stdout + "\n"
#             error_message += "STDERR: " + stderr
#             raise Exception(error_message)
        
#         # Filter the prepared_pdbqt to remove water and heteroatoms, just like for the PDB
#         def is_standard_atom_pdbqt(line):
#             if not (line.startswith('ATOM') or line.startswith('HETATM')):
#                 return False
#             resname = line[17:20].strip()
#             if resname == 'HOH':
#                 return False
#             standard_aas = {'ALA','ARG','ASN','ASP','CYS','GLN','GLU','GLY','HIS','ILE','LEU','LYS','MET','PHE','PRO','SER','THR','TRP','TYR','VAL'}
#             return resname in standard_aas
#         tmp_pdbqt = output_pdbqt + '.tmp'
#         with open(output_pdbqt, 'r') as fin, open(tmp_pdbqt, 'w') as fout:
#             for line in fin:
#                 if is_standard_atom_pdbqt(line) or not (line.startswith('ATOM') or line.startswith('HETATM')):
#                     fout.write(line)
#         os.replace(tmp_pdbqt, output_pdbqt)
        
#         return True
#     except Exception as e:
#         log_stderr("Error in protein preparation: {0}".format(str(e)))
#         import traceback
#         traceback.print_exc(file=sys.stderr)
#         return False

# def main():
#     """Main function to process proteins."""
#     try:
#         input_data = json.loads(sys.stdin.read())
#         protein = input_data.get('protein_data', {})
#         settings = input_data.get('preparation_settings', {})
        
#         protein_id = protein.get('id')
#         pdb_id = protein.get('pdb_id')
#         uniprot_id = protein.get('uniprot_id')
#         sequence = protein.get('sequence')
        
#         log_stderr("Processing protein {0}: PDB={1}, UniProt={2}".format(protein_id, pdb_id, uniprot_id))
#         log_stderr("Preparation settings: {0}".format(json.dumps(settings, indent=2)))
        
#         # Correctly join paths for backend directory structure
#         backend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
#         base_dir = os.path.join(backend_dir, 'prepared_protein', protein_id)
#         pdb_dir = os.path.join(base_dir, 'pdb')
#         pdbqt_dir = os.path.join(base_dir, 'pdbqt')

#         if not os.path.exists(pdb_dir):
#             os.makedirs(pdb_dir)
#         if not os.path.exists(pdbqt_dir):
#             os.makedirs(pdbqt_dir)
        
#         downloaded_pdb = os.path.join(pdb_dir, "{0}_source.pdb".format(protein_id))
#         input_pdb = os.path.join(pdb_dir, "{0}_input.pdb".format(protein_id))
#         prepared_pdbqt = os.path.join(pdbqt_dir, "{0}_prepared.pdbqt".format(protein_id))
        
#         structure_obtained = False
#         if pdb_id:
#             log_stderr("Attempting to download PDB structure for {0}".format(pdb_id))
#             if download_pdb(pdb_id, downloaded_pdb):
#                 shutil.copy2(downloaded_pdb, input_pdb)
#                 structure_obtained = True
        
#         if not structure_obtained and uniprot_id:
#             log_stderr("Attempting to download AlphaFold structure for {0}".format(uniprot_id))
#             if download_alphafold_pdb(uniprot_id, downloaded_pdb):
#                 shutil.copy2(downloaded_pdb, input_pdb)
#                 structure_obtained = True
        
#         if not structure_obtained and sequence:
#             log_stderr("Using provided sequence")
#             with open(input_pdb, 'w') as f:
#                 f.write(sequence)
#             structure_obtained = True
#             # Check if the written file is a valid PDB (must contain ATOM or HETATM)
#             if not any(line.startswith('ATOM') or line.startswith('HETATM') for line in open(input_pdb)):
#                 raise Exception("No valid PDB structure could be obtained for this protein. Please check the PDB ID or provide a valid structure.")
        
#         if not structure_obtained and uniprot_id:
#             log_stderr("Attempting to fetch sequence from UniProt for {0}".format(uniprot_id))
#             fetched_sequence = fetch_uniprot_sequence(uniprot_id)
#             if fetched_sequence:
#                 # This is a fallback and might not be a real PDB, just a sequence file
#                 with open(input_pdb, 'w') as f:
#                     f.write(fetched_sequence)
#                 structure_obtained = True
        
#         if not structure_obtained:
#             error_msg = "Could not obtain protein structure or sequence."
#             if pdb_id:
#                 error_msg += f" PDB ID '{pdb_id}' not found or invalid."
#             if uniprot_id:
#                 error_msg += f" UniProt ID '{uniprot_id}' not found or invalid."
#             if sequence:
#                 error_msg += " Provided sequence could not be processed."
#             raise Exception(error_msg)
        
#         fixed_pdb = os.path.join(pdb_dir, f"{protein_id}_fixed.pdb")
#         if PDBFIXER_AVAILABLE:
#             fixer = PDBFixer(filename=input_pdb)
#             fixer.findMissingResidues()
#             fixer.findMissingAtoms()
#             fixer.addMissingAtoms()
#             fixer.addMissingHydrogens(pH=7.0)
#             with open(fixed_pdb, 'w') as f:
#                 PDBFile.writeFile(fixer.topology, fixer.positions, f)
#         else:
#             log_stderr("PDBFixer not available, skipping missing residue fixing.")
#             shutil.copy2(input_pdb, fixed_pdb)

#         # Biopython cleaning, output to prepared_pdb
#         prepared_pdb = os.path.join(pdb_dir, f"{protein_id}_prepared.pdb")
#         class ProteinSelect(Select):
#             def accept_residue(self, residue):
#                 standard_aas = {'ALA','ARG','ASN','ASP','CYS','GLN','GLU','GLY','HIS','ILE','LEU','LYS','MET','PHE','PRO','SER','THR','TRP','TYR','VAL'}
#                 return residue.get_resname() in standard_aas
#         parser = PDBParser(QUIET=True)
#         structure = parser.get_structure("protein", fixed_pdb)
#         # Detect missing residues after fixing
#         for chain in structure[0]:
#             residues = [res for res in chain.get_residues() if res.id[0] == ' ']
#             res_nums = [res.id[1] for res in residues]
#             if res_nums:  # Only check for missing residues if there are residues
#                 missing = [i for i in range(min(res_nums), max(res_nums)) if i not in res_nums]
#                 if missing:
#                     log_stderr(f"Warning: Missing residues in chain {chain.id}: {missing}")
#             else:
#                 log_stderr(f"Warning: Chain {chain.id} has no standard residues")
#         io = PDBIO()
#         io.set_structure(structure)
#         io.save(prepared_pdb, ProteinSelect())
#         # Use prepared_pdb for all further steps
#         if not prepare_protein_with_autodocktools(prepared_pdb, prepared_pdbqt, settings):
#             raise Exception("Protein preparation with AutoDockTools failed")
#         # Run P2Rank on the prepared PDB (with hydrogens)
#         p2rank_dir = os.path.join(pdb_dir, 'p2rank_output')
#         p2rank_result = run_p2rank(prepared_pdb, p2rank_dir)
#         log_stderr(f"[DEBUG] p2rank_result: {p2rank_result}")
#         if p2rank_result['status'] == 'error':
#             raise Exception(f"P2Rank failed: {p2rank_result['error']}")
#         pockets = p2rank_result.get('pockets', [])
#         mean_score = sum(p['score'] for p in pockets) / len(pockets) if pockets else 0
#         result = {
#             "status": "success",
#             "protein_id": protein_id,
#             "prepared_files": {
#                 "pdb": os.path.relpath(prepared_pdb, backend_dir),
#                 "pdbqt": os.path.relpath(prepared_pdbqt, backend_dir)
#             },
#             "preparation_settings": settings,
#             "pockets": pockets,
#             "p2rank_output_path": os.path.relpath(p2rank_dir, backend_dir),
#             "p2rank_status": "completed",
#             "p2rank_pocket_count": len(pockets),
#             "p2rank_mean_score": round(mean_score, 3),
#             "visualization_note": "For ribbon/cartoon visualization, use the PDB file. PDBQT is for docking and will appear as ball-and-stick."
#         }
#         log_stderr(f"[DEBUG] Final result JSON: {json.dumps(result, indent=2)}")
#         print(json.dumps(result, indent=2))
        
#     except Exception as e:
#         log_stderr(str(e))
#         error_result = {
#             "status": "error",
#             "error": str(e),
#         }
#         print(json.dumps(error_result, indent=2))
#         sys.exit(1)

# if __name__ == "__main__":
#     main()


from __future__ import with_statement
import os
import sys
import json
import urllib.request
import urllib.error
import subprocess
import shutil
from datetime import datetime
import json as pyjson
import ssl

# --- Utility Functions ---
def log_stderr(message):
    """Writes a message to stderr."""
    sys.stderr.write(str(message) + '\n')
    sys.stderr.flush()

try:
    from Bio.PDB import PDBParser, PDBIO, Select
except ImportError:
    log_stderr('Biopython is required for advanced PDB cleaning. Install with: conda install -c conda-forge biopython')
    sys.exit(1)

# Make PDBFixer optional
PDBFIXER_AVAILABLE = False
try:
    from pdbfixer import PDBFixer
    from openmm.app import PDBFile
    PDBFIXER_AVAILABLE = True
except ImportError:
    log_stderr('PDBFixer not available - skipping missing residue fixing. Install with: conda install -c conda-forge pdbfixer openmm')
    PDBFIXER_AVAILABLE = False

# --- Configuration ---
JAVA_HOME = os.getenv('JAVA_HOME')
if not JAVA_HOME:
    log_stderr("Warning: JAVA_HOME environment variable not set. Falling back to 'java' in PATH.")
    JAVA_BIN = 'java'
else:
    JAVA_BIN = os.path.join(JAVA_HOME, 'bin', 'java.exe')

P2RANK_HOME = os.getenv('P2RANK_HOME')
if not P2RANK_HOME:
    raise EnvironmentError("Error: The P2RANK_HOME environment variable is not set. Please define it in your .env file.")

P2RANK_JAR = os.path.join(P2RANK_HOME, 'bin', 'p2rank.jar')
P2RANK_LIB = os.path.join(P2RANK_HOME, 'bin', 'lib', '*')
P2RANK_CMD = [
    JAVA_BIN,
    '-cp',
    f'{P2RANK_JAR}{os.pathsep}{P2RANK_LIB}',
    'cz.siret.prank.program.Main',
    'predict'
]

def check_pdb_downloadable(pdb_id):
    """Check via RCSB GraphQL API if the PDB entry is released and downloadable."""
    url = "https://data.rcsb.org/graphql"
    query = """
    query structure($id: String!) {
      entry(entry_id: $id) {
        rcsb_id
        pdbx_database_status { pdb_format_compatible }
        rcsb_accession_info { initial_release_date }
      }
    }
    """
    variables = {"id": pdb_id.upper()}
    data = pyjson.dumps({"query": query, "variables": variables}).encode('utf-8')
    req = urllib.request.Request(url, data=data, headers={'Content-Type': 'application/json'})
    try:
        context = ssl._create_unverified_context()
        with urllib.request.urlopen(req, context=context, timeout=20) as resp:
            resp_json = pyjson.loads(resp.read().decode('utf-8'))
            entry = resp_json.get('data', {}).get('entry')
            if not entry:
                return False, "PDB ID not found in RCSB database."
            status = entry.get('pdbx_database_status', {})
            if not status or not status.get('pdb_format_compatible'):
                return False, "PDB entry exists but is not downloadable as PDB format."
            release = entry.get('rcsb_accession_info', {}).get('initial_release_date')
            if not release:
                return False, "PDB entry is not yet released."
            return True, None
    except Exception as e:
        return False, f"Error checking PDB status: {e}"

def download_pdb(pdb_id, output_path):
    """Download PDB file from RCSB PDB."""
    ok, warn = check_pdb_downloadable(pdb_id)
    if not ok:
        log_stderr(f"WARNING: {warn} Please enter a valid PDB ID or check if the structure is downloadable from RCSB.")
        return False
    url = f"https://files.rcsb.org/download/{pdb_id.upper()}.pdb"
    try:
        with urllib.request.urlopen(url, timeout=60) as response:
            if response.getcode() == 200:
                with open(output_path, 'w') as f:
                    f.write(response.read().decode('utf-8'))
                log_stderr(f"Successfully downloaded PDB structure for {pdb_id}")
                return True
        log_stderr(f"Failed to download PDB structure for {pdb_id}: HTTP {response.getcode()}")
        return False
    except urllib.error.HTTPError as e:
        log_stderr(f"Failed to download PDB structure for {pdb_id}: HTTP {e.code}")
        return False
    except Exception as e:
        log_stderr(f"Error downloading PDB structure for {pdb_id}: {e}")
        return False

def download_alphafold_pdb(uniprot_id, output_path):
    """Download PDB file from AlphaFold DB."""
    url = f"https://alphafold.ebi.ac.uk/files/AF-{uniprot_id}-F1-model_v4.pdb"
    try:
        with urllib.request.urlopen(url, timeout=60) as response:
            if response.getcode() == 200:
                with open(output_path, 'w') as f:
                    f.write(response.read().decode('utf-8'))
                log_stderr(f"Successfully downloaded AlphaFold structure for {uniprot_id}")
                return True
        log_stderr(f"Failed to download AlphaFold structure for {uniprot_id}: HTTP {response.getcode()}")
        return False
    except urllib.error.HTTPError as e:
        log_stderr(f"Failed to download AlphaFold structure for {uniprot_id}: HTTP {e.code}")
        return False
    except Exception as e:
        log_stderr(f"Error downloading AlphaFold structure for {uniprot_id}: {e}")
        return False

def run_p2rank(pdb_path, output_dir):
    import csv
    log_stderr(f"[run_p2rank] Input PDB: {pdb_path}")
    log_stderr(f"[run_p2rank] Output dir: {output_dir}")
    if not os.path.exists(output_dir):
        os.makedirs(output_dir)
    cmd = P2RANK_CMD + ['-f', pdb_path, '-o', output_dir]
    log_stderr(f"[run_p2rank] Running command: {' '.join(cmd)}")
    process = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    stdout, stderr = process.communicate()
    log_stderr(f"[run_p2rank] P2Rank stdout: {stdout}")
    log_stderr(f"[run_p2rank] P2Rank stderr: {stderr}")
    log_stderr(f"[run_p2rank] Return code: {process.returncode}")
    if process.returncode != 0:
        return {'status': 'error', 'error': stderr}
    base = os.path.splitext(os.path.basename(pdb_path))[0]
    pred_csv = os.path.join(output_dir, f"{base}.pdb_predictions.csv")
    log_stderr(f"[run_p2rank] Looking for CSV: {pred_csv}")
    pockets = []
    if os.path.exists(pred_csv):
        with open(pred_csv, newline='') as f:
            reader = csv.DictReader(f, skipinitialspace=True)
            for row in reader:
                try:
                    stripped_row = {k.strip(): v.strip() if v else '' for k, v in row.items()}
                    pockets.append({
                        'id': stripped_row.get('name', ''),
                        'rank': int(stripped_row.get('rank', '0')),
                        'score': float(stripped_row.get('score', '0')),
                        'center': {
                            'x': float(stripped_row.get('center_x', '0')),
                            'y': float(stripped_row.get('center_y', '0')),
                            'z': float(stripped_row.get('center_z', '0'))
                        },
                        'residues': stripped_row.get('residue_ids', '').split() if stripped_row.get('residue_ids') else []
                    })
                except Exception as e:
                    log_stderr(f"Error parsing pocket row: {row} ({e})")
    else:
        log_stderr(f"[DEBUG] P2Rank CSV not found at: {pred_csv}")
    return {'status': 'success', 'pockets': pockets}

def prepare_protein_with_autodocktools(input_pdb, output_pdbqt, settings=None):
    """Prepare protein using AutoDockTools by calling the prepare_receptor4.py script."""
    try:
        # --- MODIFICATION START ---
        # Get MGLTools paths from environment variables
        mgltools_python = os.getenv('MGLTOOLS_PYTHON_PATH')
        prepare_receptor_script = os.getenv('PREPARE_RECEPTOR4_SCRIPT_PATH')
        # Validate that the environment variables are set
        if not mgltools_python or not os.path.exists(mgltools_python):
            raise EnvironmentError(f"MGLTools Python executable not found. Please set MGLTOOLS_PYTHON_PATH in your .env file.")
        if not prepare_receptor_script or not os.path.exists(prepare_receptor_script):
            raise EnvironmentError(f"prepare_receptor4.py script not found. Please set PREPARE_RECEPTOR4_SCRIPT_PATH in your .env file.")
        # --- MODIFICATION END ---
        cmd = [
            mgltools_python,
            prepare_receptor_script,
            '-r', input_pdb,
            '-o', output_pdbqt,
            '-A', 'checkhydrogens',
            '-U', 'nphs_lps_waters_nonstdres'
        ]
        log_stderr(f"Running prepare_receptor4.py with command: {' '.join(cmd)}")
        process = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        stdout, stderr = process.communicate()
        if process.returncode != 0:
            raise Exception(f"prepare_receptor4.py failed.\nSTDOUT: {stdout}\nSTDERR: {stderr}")
        if not os.path.exists(output_pdbqt) or os.path.getsize(output_pdbqt) == 0:
            raise Exception(f"PDBQT file was not created or is empty after running prepare_receptor4.py.\nSTDOUT: {stdout}\nSTDERR: {stderr}")
        return True
    except Exception as e:
        log_stderr(f"Error in protein preparation: {e}")
        import traceback
        traceback.print_exc(file=sys.stderr)
        return False

# ✅ NEW: Proper Residue Selector Class
class ResidueSelector(Select):
    """Custom selector to keep only standard amino acids."""
    def __init__(self):
        self.standard_resnames = {
            'ALA', 'ARG', 'ASN', 'ASP', 'CYS',
            'GLN', 'GLU', 'GLY', 'HIS', 'ILE',
            'LEU', 'LYS', 'MET', 'PHE', 'PRO',
            'SER', 'THR', 'TRP', 'TYR', 'VAL'
        }

    def accept_residue(self, residue):
        return 1 if residue.get_resname() in self.standard_resnames else 0

def main():
    """Main function to process proteins."""
    try:
        input_data = json.loads(sys.stdin.read())
        protein = input_data.get('protein_data', {})
        settings = input_data.get('preparation_settings', {})
        protein_id = protein.get('id')
        pdb_id = protein.get('pdb_id')
        uniprot_id = protein.get('uniprot_id')
        log_stderr(f"Processing protein {protein_id}: PDB={pdb_id}, UniProt={uniprot_id}")
        backend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
        base_dir = os.path.join(backend_dir, 'prepared_protein', protein_id)
        pdb_dir = os.path.join(base_dir, 'pdb')
        pdbqt_dir = os.path.join(base_dir, 'pdbqt')
        os.makedirs(pdb_dir, exist_ok=True)
        os.makedirs(pdbqt_dir, exist_ok=True)
        input_pdb = os.path.join(pdb_dir, f"{protein_id}_input.pdb")
        prepared_pdbqt = os.path.join(pdbqt_dir, f"{protein_id}_prepared.pdbqt")
        structure_obtained = False
        if protein.get('file_content'):
            with open(input_pdb, 'w') as f:
                f.write(protein['file_content'])
            structure_obtained = True
        elif pdb_id:
            structure_obtained = download_pdb(pdb_id, input_pdb)
        elif uniprot_id:
            structure_obtained = download_alphafold_pdb(uniprot_id, input_pdb)
        if not structure_obtained:
            raise Exception("Could not obtain protein structure. Please provide a valid PDB ID, UniProt ID, or file content.")
        prepared_pdb = os.path.join(pdb_dir, f"{protein_id}_prepared.pdb")
        if PDBFIXER_AVAILABLE:
            fixer = PDBFixer(filename=input_pdb)
            fixer.findMissingResidues()
            fixer.findNonstandardResidues()
            fixer.replaceNonstandardResidues()
            fixer.removeHeterogens(True)  # Keep water
            fixer.findMissingAtoms()
            fixer.addMissingAtoms()
            fixer.addMissingHydrogens(7.0)
            with open(prepared_pdb, 'w') as f:
                PDBFile.writeFile(fixer.topology, fixer.positions, f)
        else:
            log_stderr("PDBFixer not available, using Biopython for basic cleaning.")
            parser = PDBParser(QUIET=True)
            structure = parser.get_structure("protein", input_pdb)
            io = PDBIO()
            io.set_structure(structure)
            # ✅ Fixed: Use ResidueSelector class instead of invalid lambda
            io.save(prepared_pdb, ResidueSelector())
        if not prepare_protein_with_autodocktools(prepared_pdb, prepared_pdbqt, settings):
            raise Exception("Protein preparation with AutoDockTools failed")
        p2rank_dir = os.path.join(base_dir, 'p2rank_output')
        p2rank_result = run_p2rank(prepared_pdb, p2rank_dir)
        if p2rank_result['status'] == 'error':
            raise Exception(f"P2Rank failed: {p2rank_result['error']}")
        result = {
            "status": "success",
            "protein_id": protein_id,
            "prepared_files": {
                "pdb": os.path.relpath(prepared_pdb, backend_dir).replace('\\', '/'),
                "pdbqt": os.path.relpath(prepared_pdbqt, backend_dir).replace('\\', '/')
            },
            "pockets": p2rank_result.get('pockets', [])
        }
        print(json.dumps(result, indent=2))
    except Exception as e:
        log_stderr(str(e))
        error_result = {"status": "error", "error": str(e)}
        print(json.dumps(error_result, indent=2))
        sys.exit(1)

if __name__ == "__main__":
    main()