#!/usr/bin/env python3
"""
Test script to verify required package imports
"""

try:
    from pdbfixer import PDBFixer
    from openmm.app import PDBFile
    import openmm as mm
    from openmm import unit
    print("Successfully imported OpenMM and PDBFixer")
except ImportError as e:
    print(f"Import Error: {str(e)}")

try:
    from Bio import PDB
    print("Successfully imported BioPython")
except ImportError as e:
    print(f"Import Error: {str(e)}")

try:
    import requests
    print("Successfully imported requests")
except ImportError as e:
    print(f"Import Error: {str(e)}") 