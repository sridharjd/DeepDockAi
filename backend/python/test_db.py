#!/usr/bin/env python3
import pymysql

# Database configuration
db_config = {
    'host': 'localhost',
    'user': 'root',
    'password': 'newpass123',
    'database': 'moldock_pro',
    'charset': 'utf8mb4',
    'cursorclass': pymysql.cursors.DictCursor
}

try:
    conn = pymysql.connect(**db_config)
    cursor = conn.cursor()
    
    # Check proteins
    cursor.execute("SELECT id, name FROM proteins LIMIT 5")
    proteins = cursor.fetchall()
    print("Available proteins:")
    for protein in proteins:
        print(f"  {protein['id']}: {protein['name']}")
    
    # Check ligands with SMILES
    cursor.execute("SELECT id, name, smiles_string FROM ligands WHERE smiles_string IS NOT NULL LIMIT 5")
    ligands = cursor.fetchall()
    print("\nAvailable ligands with SMILES:")
    for ligand in ligands:
        print(f"  {ligand['id']}: {ligand['name']} - SMILES: {ligand['smiles_string'][:50]}...")
    
    conn.close()
    
except Exception as e:
    print(f"Database error: {e}") 