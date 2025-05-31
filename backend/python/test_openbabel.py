#!/usr/bin/env python3
"""
Test script to verify OpenBabel installation and functionality
"""

import subprocess
import sys
import os

def test_openbabel():
    """Test OpenBabel installation and basic functionality"""
    print("Testing OpenBabel installation...")
    
    # Test path
    obabel_path = 'C:\\Program Files\\OpenBabel-3.1.1\\obabel.exe'
    print(f"\n1. Checking if OpenBabel exists at: {obabel_path}")
    if os.path.exists(obabel_path):
        print("✓ OpenBabel executable found!")
    else:
        print("✗ OpenBabel executable not found!")
        return False
    
    # Test version
    print("\n2. Testing OpenBabel version command...")
    try:
        result = subprocess.run([obabel_path, '-V'], 
                              capture_output=True, 
                              text=True)
        print(f"Command output: {result.stdout}")
        print(f"Return code: {result.returncode}")
        if result.returncode == 0:
            print("✓ OpenBabel version command successful!")
        else:
            print("✗ OpenBabel version command failed!")
            print(f"Error: {result.stderr}")
            return False
    except Exception as e:
        print(f"✗ Error running OpenBabel: {str(e)}")
        return False
    
    # Test basic conversion
    print("\n3. Testing basic SMILES to SDF conversion...")
    try:
        # Create a temporary SMILES file
        with open('test.smi', 'w') as f:
            f.write('CC(=O)OC1=CC=CC=C1C(=O)O\n')  # Aspirin SMILES
        
        # Try to convert SMILES to SDF
        result = subprocess.run([
            obabel_path,
            '-ismi', 'test.smi',
            '-osdf', '-O', 'test.sdf',
            '--gen3d'
        ], capture_output=True, text=True)
        
        print(f"Command output: {result.stdout}")
        print(f"Return code: {result.returncode}")
        
        if result.returncode == 0 and os.path.exists('test.sdf'):
            print("✓ SMILES to SDF conversion successful!")
            # Clean up test files
            os.remove('test.smi')
            os.remove('test.sdf')
        else:
            print("✗ SMILES to SDF conversion failed!")
            print(f"Error: {result.stderr}")
            return False
            
    except Exception as e:
        print(f"✗ Error during conversion test: {str(e)}")
        return False
    
    print("\nAll tests completed successfully!")
    return True

if __name__ == '__main__':
    success = test_openbabel()
    sys.exit(0 if success else 1) 