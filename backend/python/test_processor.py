#!/usr/bin/env python3
"""
Test script for protein processor
"""

import json
import os
from protein_processor import process_protein

def main():
    # Test protein data
    protein_data = {
        'id': 'test_protein',
        'name': 'Test Protein',
        'pdb_id': '1FMK'  # Using a small protein structure
    }
    
    # Preparation settings
    preparation_settings = {
        'addMissingResidues': True,
        'addMissingAtoms': True,
        'addMissingHydrogens': True,
        'pH': 7.4,
        'removeHeterogens': True,
        'removeWater': True
    }
    
    try:
        # Process the protein
        result = process_protein(protein_data, preparation_settings)
        
        # Print results
        print("\nProcessing Results:")
        print(json.dumps(result, indent=2))
        
        # Verify output files exist
        if result['status'] == 'success':
            pdb_file = result['prepared_files']['pdb_file']
            pdbqt_file = result['prepared_files']['pdbqt_file']
            
            print("\nVerifying output files:")
            print(f"PDB file exists: {os.path.exists(pdb_file)}")
            print(f"PDBQT file exists: {os.path.exists(pdbqt_file)}")
            
            if os.path.exists(pdb_file):
                print(f"PDB file size: {os.path.getsize(pdb_file)} bytes")
            if os.path.exists(pdbqt_file):
                print(f"PDBQT file size: {os.path.getsize(pdbqt_file)} bytes")
    
    except Exception as e:
        print(f"Error processing protein: {str(e)}")

if __name__ == '__main__':
    main() 