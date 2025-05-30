
#!/usr/bin/env python3
"""
Setup script to install Python dependencies for ligand and protein processing
"""

import subprocess
import sys
import os

def install_dependencies():
    """Install required Python packages"""
    requirements_file = os.path.join(os.path.dirname(__file__), 'requirements.txt')
    
    try:
        print("Installing Python dependencies...")
        subprocess.check_call([
            sys.executable, '-m', 'pip', 'install', '-r', requirements_file
        ])
        print("Dependencies installed successfully!")
        return True
    except subprocess.CalledProcessError as e:
        print(f"Failed to install dependencies: {e}")
        return False

def test_imports():
    """Test if all required packages can be imported"""
    packages = [
        ('rdkit', 'from rdkit import Chem'),
        ('openbabel', 'import openbabel'),
        ('biopython', 'from Bio import PDB'),
        ('numpy', 'import numpy'),
        ('scipy', 'import scipy')
    ]
    
    success = True
    for package_name, import_statement in packages:
        try:
            exec(import_statement)
            print(f"✅ {package_name} imported successfully")
        except ImportError as e:
            print(f"❌ Failed to import {package_name}: {e}")
            success = False
    
    return success

if __name__ == '__main__':
    print("Setting up Python environment for molecular processing...")
    
    if install_dependencies():
        print("\nTesting imports...")
        if test_imports():
            print("\n🎉 Python environment setup completed successfully!")
        else:
            print("\n⚠️  Some packages failed to import. Please check the installation.")
            sys.exit(1)
    else:
        print("\n❌ Failed to install dependencies.")
        sys.exit(1)
