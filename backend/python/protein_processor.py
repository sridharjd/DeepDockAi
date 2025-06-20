import os
import sys
import json
import logging
import requests
import subprocess
from datetime import datetime
from pathlib import Path
from pdbfixer import pdbfixer # Keep this line, but comment out if it's the old import
from Bio import PDB
from Bio.PDB import PDBParser, PDBIO
from Bio.PDB.DSSP import dssp_dict_from_pdb_file
import openbabel
from openbabel import openbabel
# import sqlite3 # Remove this import
from typing import Dict, Any, Optional, List, Tuple
import config  # Changed from relative import to absolute import
import csv

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='[%(asctime)s] %(levelname)s: %(message)s',
    datefmt='%Y-%m-%d %H:%M:%S'
)
logger = logging.getLogger(__name__)

def verify_pdb_id(pdb_id: str) -> bool:
    """Verify if PDB ID exists in RCSB PDB."""
    logger.info(f"Verifying PDB ID: {pdb_id}")
    try:
        # First check if it's a valid PDB ID format
        if not pdb_id or len(pdb_id) != 4:
            return False
            
        # Check if the PDB exists
        url = f"https://data.rcsb.org/rest/v1/core/entry/{pdb_id}"
        response = requests.get(url)
        return response.status_code == 200
    except Exception as e:
        logger.error(f"Error verifying PDB ID: {str(e)}")
        return False

def download_pdb(pdb_id: str, output_dir: str) -> str:
    """Download PDB file from RCSB PDB."""
    logger.info(f"Downloading PDB file for {pdb_id}")
    
    # First verify the PDB ID
    if not verify_pdb_id(pdb_id):
        raise ValueError(f"Invalid or non-existent PDB ID: {pdb_id}")
    
    url = f"https://files.rcsb.org/download/{pdb_id}.pdb"
    output_path = os.path.join(output_dir, f"{pdb_id}.pdb")
    
    try:
        response = requests.get(url)
        response.raise_for_status()
        
        with open(output_path, 'w') as f:
            f.write(response.text)
        
        logger.info(f"Successfully downloaded PDB file: {output_path}")
        return output_path
    except requests.exceptions.HTTPError as e:
        if e.response.status_code == 404:
            raise ValueError(f"PDB ID {pdb_id} not found in RCSB PDB database")
        else:
            raise ValueError(f"Error downloading PDB file: {str(e)}")
    except Exception as e:
        raise ValueError(f"Error downloading PDB file: {str(e)}")

def preprocess_pdb(input_file: str, output_file: str) -> None:
    """Preprocess PDB file to handle common issues."""
    logger.info(f"Preprocessing PDB file: {input_file}")
    
    try:
        # Read the PDB file
        with open(input_file, 'r') as f:
            lines = f.readlines()
        
        # Process the file
        seen_atoms = set()  # Track seen atoms to handle duplicates
        processed_lines = []
        
        for line in lines:
            if line.startswith('ATOM') or line.startswith('HETATM'):
                # Extract atom identifier (chain + resnum + atom name)
                atom_id = line[21:26] + line[12:16]  # Chain + resnum + atom name
                
                if atom_id in seen_atoms:
                    logger.warning(f"Skipping duplicate atom: {line.strip()}")
                    continue
                    
                seen_atoms.add(atom_id)
                processed_lines.append(line)
            else:
                processed_lines.append(line)
        
        # Write the processed file
        with open(output_file, 'w') as f:
            f.writelines(processed_lines)
            
        logger.info(f"Successfully preprocessed PDB file: {output_file}")
    except Exception as e:
        logger.error(f"Error preprocessing PDB file: {str(e)}")
        raise

def validate_protein_structure(pdb_file: str) -> Tuple[bool, List[str], List[str]]:
    """Validate protein structure using BioPython."""
    logger.info(f"Validating protein structure: {pdb_file}")
    
    errors = []
    warnings = []
    is_valid = True
    
    try:
        parser = PDBParser(QUIET=True)
        structure = parser.get_structure('protein', pdb_file)
        
        # Check for missing atoms
        for model in structure:
            for chain in model:
                for residue in chain:
                    if residue.id[0] == ' ':  # Only check standard residues
                        if not all(atom in residue for atom in ['N', 'CA', 'C', 'O']):
                            errors.append(f"Missing backbone atoms in residue {residue.id}")
                            is_valid = False
        
        # Check for duplicate atoms
        seen_atoms = set()
        for model in structure:
            for chain in model:
                for residue in chain:
                    for atom in residue:
                        atom_id = f"{chain.id}_{residue.id}_{atom.id}"
                        if atom_id in seen_atoms:
                            warnings.append(f"Duplicate atom found: {atom_id}")
                        seen_atoms.add(atom_id)
        
        # Check for gaps in sequence
        for model in structure:
            for chain in model:
                residues = [r for r in chain if r.id[0] == ' ']
                if len(residues) > 1:
                    for i in range(len(residues)-1):
                        if residues[i+1].id[1] - residues[i].id[1] > 1:
                            warnings.append(f"Gap in sequence between residues {residues[i].id} and {residues[i+1].id}")
        
        logger.info(f"Structure validation complete. Valid: {is_valid}")
        return is_valid, errors, warnings
        
    except Exception as e:
        error_msg = f"Error validating structure: {str(e)}"
        logger.error(error_msg)
        errors.append(error_msg)
        return False, errors, warnings

def prepare_with_pdbfixer(input_file: str, output_file: str, settings: Dict[str, Any]) -> None:
    """Prepare protein structure using PDBFixer."""
    logger.info(f"Preparing protein structure with PDBFixer: {input_file}")
    
    try:
        from openmm.app import PDBFile
        from openmm import unit
        
        # Create PDBFixer object
        fixer = pdbfixer.PDBFixer(input_file)
        
        # Apply fixes based on settings
        if settings.get('addMissingResidues', True):
            fixer.findMissingResidues()
            fixer.findNonstandardResidues()
            fixer.replaceNonstandardResidues()
            fixer.removeHeterogens(keepWater=not settings.get('removeWater', True))
            fixer.findMissingAtoms()
            fixer.addMissingAtoms()
        
        if settings.get('addMissingHydrogens', True):
            fixer.addMissingHydrogens(settings.get('pH', 7.4))
        
        # Save the fixed structure
        PDBFile.writeFile(fixer.topology, fixer.positions, open(output_file, 'w'))
        logger.info(f"Successfully prepared structure: {output_file}")
        
    except Exception as e:
        logger.error(f"Error in protein preparation: {str(e)}")
        raise

def filter_pdbqt_for_vina(pdbqt_path: str):
    """Remove any lines not starting with ATOM, HETATM, ENDMDL, or END."""
    allowed = ('ATOM', 'HETATM', 'ENDMDL', 'END')
    with open(pdbqt_path, 'r') as f:
        lines = f.readlines()
    with open(pdbqt_path, 'w') as f:
        for line in lines:
            if line[:6].strip() in allowed:
                f.write(line)

def convert_to_pdbqt_with_fallback(prepared_pdb_path: str, pdbqt_path: str) -> None:
    """Convert PDB file to PDBQT format using OpenBabel Python API, fallback to CLI if needed. Ensures Vina-ready output (only ATOM/HETATM, hydrogens, charges, no extra records)."""
    import shutil
    import subprocess
    logger.info(f"Converting PDB to PDBQT using OpenBabel Python API: {prepared_pdb_path}")
    # Use forward slashes for compatibility
    prepared_pdb_path = prepared_pdb_path.replace('\\', '/')
    pdbqt_path = pdbqt_path.replace('\\', '/')
    try:
        from openbabel import openbabel
        obConversion = openbabel.OBConversion()
        obConversion.SetInAndOutFormats("pdb", "pdbqt")
        # Add options for hydrogens and partial charges (no gen3d)
        obConversion.AddOption("h", obConversion.OUTOPTIONS)  # Add hydrogens
        obConversion.AddOption("p", obConversion.OUTOPTIONS)  # Write partial charges
        mol = openbabel.OBMol()
        if not obConversion.ReadFile(mol, prepared_pdb_path):
            raise Exception(f"Failed to read PDB file: {prepared_pdb_path}")
        mol.AddHydrogens()
        builder = openbabel.OBBuilder()
        builder.Build(mol)
        charge_model = openbabel.OBChargeModel.FindType("gasteiger")
        if charge_model is not None:
            charge_model.ComputeCharges(mol)
        if not obConversion.WriteFile(mol, pdbqt_path):
            raise Exception(f"Failed to write PDBQT file: {pdbqt_path}")
        logger.info(f"Successfully converted to PDBQT with OpenBabel Python API: {pdbqt_path}")
        filter_pdbqt_for_vina(pdbqt_path)
        return
    except Exception as e:
        logger.error(f"OpenBabel Python API failed: {str(e)}. Falling back to CLI.")
    # Fallback to CLI
    try:
        # Try to use 'obabel' from PATH, do NOT use --gen3d
        cmd = [
            'obabel',
            prepared_pdb_path,
            '-O', pdbqt_path,
            '-h',
            '--partialcharge', 'gasteiger'
        ]
        logger.info(f"Running OpenBabel CLI: {' '.join(cmd)}")
        result = subprocess.run(cmd, capture_output=True, text=True)
        if result.returncode != 0:
            logger.error(f"OpenBabel CLI failed: {result.stderr}")
            raise Exception(f"OpenBabel CLI failed: {result.stderr}")
        if not os.path.exists(pdbqt_path) or os.path.getsize(pdbqt_path) == 0:
            raise Exception("OpenBabel CLI did not create output file or file is empty")
        logger.info(f"Successfully converted to PDBQT with OpenBabel CLI: {pdbqt_path}")
        filter_pdbqt_for_vina(pdbqt_path)
    except Exception as e:
        logger.error(f"Both OpenBabel Python API and CLI failed: {str(e)}")
        raise

def download_alphafold_pdb(uniprot_id: str, output_path: str) -> bool:
    """Download a PDB file from AlphaFold DB by UniProt ID."""
    url = f"https://alphafold.ebi.ac.uk/files/AF-{uniprot_id}-F1-model_v4.pdb"
    logger.info(f"Attempting to download AlphaFold structure for UniProt ID: {uniprot_id}")
    response = requests.get(url)
    if response.status_code == 200:
        with open(output_path, "w") as f:
            f.write(response.text)
        logger.info(f"Successfully downloaded AlphaFold PDB: {output_path}")
        return True
    else:
        logger.warning(f"AlphaFold structure not found for UniProt ID: {uniprot_id}")
        return False

def run_p2rank_pocket_detection(pdb_file: str, output_dir: str) -> Dict[str, Any]:
    """Run P2Rank pocket detection on a PDB file."""
    logger.info(f"Running P2Rank pocket detection on: {pdb_file}")
    
    try:
        # Create output directory for P2Rank
        p2rank_output_dir = os.path.join(output_dir, 'p2rank_output')
        os.makedirs(p2rank_output_dir, exist_ok=True)
        
        # Get the base filename with extension
        base_filename = os.path.basename(pdb_file)
        
        # Run P2Rank command with default configuration
        p2rank_cmd = config.P2RANK_CMD + [
            '-f', pdb_file,
            '-o', p2rank_output_dir
        ]
        
        # Log the full command for debugging
        logger.info(f"P2Rank command: {' '.join(p2rank_cmd)}")
        
        # Check if Java is available
        try:
            java_version = subprocess.run([config.JAVA_BIN, '-version'], stderr=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
            logger.info(f"Java version: {java_version.stderr}")
        except FileNotFoundError:
            raise Exception(f"Java not found at: {config.JAVA_BIN}")
            
        # Check if P2Rank files exist
        if not os.path.exists(config.P2RANK_JAR):
            raise Exception(f"P2Rank JAR not found at: {config.P2RANK_JAR}")
            
        lib_dir = os.path.dirname(config.P2RANK_LIB.replace('*', ''))
        if not os.path.exists(lib_dir):
            raise Exception(f"P2Rank lib directory not found at: {lib_dir}")
            
        if not os.path.exists(config.P2RANK_CONFIG):
            raise Exception(f"P2Rank config file not found at: {config.P2RANK_CONFIG}")
        
        # Run P2Rank
        result = subprocess.run(p2rank_cmd, stderr=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        
        # Log P2Rank output for debugging
        logger.info(f"P2Rank stdout: {result.stdout}")
        logger.info(f"P2Rank stderr: {result.stderr}")
        
        if result.returncode != 0:
            raise Exception(f"P2Rank failed: {result.stderr}")
        
        # Parse P2Rank output
        predictions_csv = os.path.join(p2rank_output_dir, f"{base_filename}_predictions.csv")
        
        logger.info(f"Looking for predictions file: {predictions_csv}")
        
        if not os.path.exists(predictions_csv):
            raise Exception(f"P2Rank predictions file not found at {predictions_csv}")
        
        # Parse predictions
        pockets = []
        try:
            with open(predictions_csv, 'r') as f:
                # Skip header line
                next(f)
                for line in f:
                    # Split by comma and strip whitespace from each part
                    parts = [p.strip() for p in line.split(',')]
                    
                    # Based on the screenshot, we need at least 10 columns
                    # name, rank, score, probability, sas_point, surf_aton, center_x, center_y, center_z, residue_ids
                    if len(parts) >= 10:  
                        try:
                            # Extract pocket ID from the 'name' column (e.g., "pocket1" -> "1")
                            pocket_id_str = parts[0].strip()
                            if pocket_id_str.startswith('pocket'):
                                pocket_id = int(pocket_id_str.replace('pocket', ''))
                            else:
                                # Fallback if the prefix is missing or different, try to parse as int directly
                                pocket_id = int(pocket_id_str)

                            rank = int(parts[1])
                            score = float(parts[2])
                            # probability = float(parts[3]) # Not currently mapped to output struct
                            sas_points = int(float(parts[4]))  # 'sas_point' for surface_points
                            surf_atoms = int(float(parts[5]))  # 'surf_aton' for size
                            center_x = float(parts[6])
                            center_y = float(parts[7])
                            center_z = float(parts[8])
                            
                            # Parse residues directly from the 'residue_ids' column (index 9)
                            residues_str = parts[9].strip()
                            # Split by space; if empty string, result is an empty list
                            residues = residues_str.split(' ') if residues_str else []

                            pocket = {
                                'id': f"pocket{pocket_id}",
                                'rank': rank,
                                'score': score,
                                'center': {
                                    'x': center_x,
                                    'y': center_y,
                                    'z': center_z
                                },
                                'size': {
                                    'x': surf_atoms,  # Using surf_aton for size
                                    'y': surf_atoms,
                                    'z': surf_atoms
                                },
                                'residues': residues,
                                'surface_points': sas_points
                            }
                            pockets.append(pocket)
                            logger.info(f"Pocket {pocket_id} has {len(residues)} residues")
                        except (ValueError, IndexError) as e:
                            logger.error(f"Error parsing pocket data from line: {str(e)}")
                            logger.error(f"Line data: {line.strip()}")
                            continue
                    else:
                        logger.warning(f"Skipping line due to insufficient columns: {line.strip()}")
        except Exception as e:
            logger.error(f"Error reading predictions file: {str(e)}")
            raise Exception(f"Failed to parse P2Rank predictions file: {str(e)}")
        
        if not pockets:
            raise Exception("No pockets detected in the protein structure")
            
        return {
            'status': 'success',
            'pockets': pockets
        }
        
    except Exception as e:
        logger.error(f"Error in P2Rank pocket detection: {str(e)}")
        return {
            'status': 'error',
            'error': str(e)
        }

def process_protein(protein_data: Dict[str, Any], settings: Dict[str, Any]) -> Dict[str, Any]:
    """Process a single protein structure, using AlphaFold as primary source, RCSB as fallback."""
    try:
        protein_id = protein_data['id']
        pdb_id = protein_data.get('pdb_id')
        uniprot_id = protein_data.get('uniprot_id')
        sequence = protein_data.get('sequence')
        
        logger.info(f"Processing protein {protein_id}: PDB={pdb_id}, UniProt={uniprot_id}")
        
        # Create output directories
        pdb_dir = os.path.join('prepared_protein', protein_id, 'pdb')
        pdbqt_dir = os.path.join('prepared_protein', protein_id, 'pdbqt')
        os.makedirs(pdb_dir, exist_ok=True)
        os.makedirs(pdbqt_dir, exist_ok=True)
        
        # Define file paths
        downloaded_pdb = os.path.join(pdb_dir, f"{protein_id}_source.pdb")
        input_pdb = os.path.join(pdb_dir, f"{protein_id}_input.pdb")
        prepared_pdb = os.path.join(pdb_dir, f"{protein_id}_prepared.pdb")
        prepared_pdbqt = os.path.join(pdbqt_dir, f"{protein_id}_prepared.pdbqt")
        
        # 1. Try AlphaFold by UniProt ID
        got_structure = False
        if uniprot_id:
            got_structure = download_alphafold_pdb(uniprot_id, downloaded_pdb)
        
        # 2. If AlphaFold fails, try RCSB by PDB ID
        if not got_structure and pdb_id:
            try:
                download_pdb(pdb_id, pdb_dir)
                rcsb_pdb_path = os.path.join(pdb_dir, f"{pdb_id}.pdb")
                import shutil
                shutil.copy2(rcsb_pdb_path, downloaded_pdb)
                got_structure = True
            except Exception as e:
                logger.error(f"Failed to download from RCSB: {e}")
                got_structure = False
        
        if not got_structure:
            error_msg = "No structure found in AlphaFold or RCSB for this protein. Please provide a valid UniProt or PDB ID."
            logger.error(error_msg)
            return {
                "status": "error",
                "error": error_msg,
                "analysis": {},
                "validation": {
                    "is_valid": False,
                    "errors": [error_msg],
                    "warnings": []
                }
            }
        
        try:
            # Copy source file to input file for preprocessing
            import shutil
            shutil.copy2(downloaded_pdb, input_pdb)
            
            # Preprocess the input file
            preprocess_pdb(input_pdb, input_pdb)
            
            # Validate structure
            is_valid, errors, warnings = validate_protein_structure(input_pdb)
            if not is_valid:
                raise ValueError(f"Invalid protein structure: {', '.join(errors)}")
            
            # Prepare structure with PDBFixer
            prepare_with_pdbfixer(input_pdb, prepared_pdb, settings)
            
            # Convert to PDBQT using OpenBabel Python API
            try:
                convert_to_pdbqt_with_fallback(prepared_pdb, prepared_pdbqt)
            except Exception as e:
                logger.warning(f"PDBQT conversion failed: {str(e)}")
                prepared_pdbqt = None
            
            # Always run P2Rank pocket detection
            logger.info("Running mandatory P2Rank pocket detection")
            pocket_result = run_p2rank_pocket_detection(prepared_pdb, pdb_dir)
            
            if pocket_result['status'] == 'error':
                raise ValueError(f"Pocket detection failed: {pocket_result['error']}")
            
            if not pocket_result.get('pockets'):
                raise ValueError("No pockets detected in the protein structure")
            
            # Add P2Rank specific fields
            p2rank_output_dir = os.path.join(pdb_dir, 'p2rank_output')
            logger.info(f"P2Rank output directory: {p2rank_output_dir}")

            # Calculate mean score
            pockets = pocket_result['pockets']
            mean_score = sum(p['score'] for p in pockets) / len(pockets) if pockets else 0

            # Get the backend directory (parent of python directory)
            backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

            return {
                "status": "success",
                "protein_id": protein_id,
                "prepared_files": {
                    "pdb": os.path.relpath(prepared_pdb, backend_dir),
                    "pdbqt": os.path.relpath(prepared_pdbqt, backend_dir) if prepared_pdbqt else None
                },
                "preparation_settings": settings,
                "pockets": pockets,
                "warnings": warnings,
                "p2rank_output_path": os.path.relpath(p2rank_output_dir, backend_dir),
                "p2rank_status": "completed",
                "p2rank_error_message": None,
                "p2rank_completed_at": datetime.now().isoformat(),
                "p2rank_settings": {"detect_pockets": True},
                "p2rank_pocket_count": len(pockets),
                "p2rank_mean_score": round(mean_score, 3)
            }
            
        except ValueError as e:
            # Clean up any created files on error
            for file_path in [downloaded_pdb, input_pdb, prepared_pdb, prepared_pdbqt]:
                if os.path.exists(file_path):
                    try:
                        os.remove(file_path)
                    except Exception as clean_up_error:
                        logger.error(f"Error during cleanup of {file_path}: {clean_up_error}")
            raise e
        
    except Exception as e:
        error_msg = f"Error processing protein: {str(e)}"
        logger.error(error_msg)
        return {
            "status": "error",
            "error": error_msg,
            "analysis": {},
            "validation": {
                "is_valid": False,
                "errors": [error_msg],
                "warnings": []
            }
        }

def main():
    """Main function to process proteins."""
    try:
        # Read input from stdin
        input_data = json.loads(sys.stdin.read())
        
        # Extract protein data and settings from the input format
        protein_data = input_data.get('protein_data', {})
        settings = input_data.get('preparation_settings', {})
        
        if not protein_data:
            raise ValueError("No protein data provided")
        
        # Map preparation settings to match PDBFixer parameters
        pdbfixer_settings = {
            "addMissingResidues": True,
            "addMissingAtoms": True,
            "addMissingHydrogens": settings.get("add_hydrogens", True),
            "pH": settings.get("ph", 7.4),
            "removeWater": settings.get("remove_water", True),
            "removeHeterogens": settings.get("remove_heteroatoms", True)
        }
        
        # Process the protein
        result = process_protein(protein_data, pdbfixer_settings)
        
        # Output result as JSON
        print(json.dumps(result, indent=2))
        
    except json.JSONDecodeError as e:
        error_result = {
            "status": "error",
            "error": f"Invalid JSON input: {str(e)}",
            "analysis": {},
            "validation": {
                "is_valid": False,
                "errors": [f"Invalid JSON input: {str(e)}"],
                "warnings": []
            }
        }
        print(json.dumps(error_result, indent=2))
        sys.exit(1)
    except Exception as e:
        error_result = {
            "status": "error",
            "error": str(e),
            "analysis": {},
            "validation": {
                "is_valid": False,
                "errors": [str(e)],
                "warnings": []
            }
        }
        print(json.dumps(error_result, indent=2))
        sys.exit(1)

if __name__ == "__main__":
    main()