
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { pool } = require('../config/database');
const authenticateToken = require('../middleware/auth');

const router = express.Router();

// Get all ligands for user
router.get('/', authenticateToken, async (req, res) => {
  try {
    const [ligands] = await pool.execute(
      'SELECT * FROM ligands WHERE created_by = ? ORDER BY created_at DESC',
      [req.user.id]
    );
    
    res.json(ligands);
  } catch (error) {
    console.error('Get ligands error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create ligand
router.post('/', authenticateToken, async (req, res) => {
  const {
    name,
    pubchem_id,
    smiles_string,
    structure_file_path,
    structure_file_url,
    molecular_weight,
    logp,
    hbd,
    hba,
    rotatable_bonds,
    lipinski_compliant = true,
    preparation_status = 'pending',
    preparation_settings = {}
  } = req.body;

  if (!name) {
    return res.status(400).json({ error: 'Ligand name is required' });
  }

  try {
    const ligandId = uuidv4();
    
    await pool.execute(`
      INSERT INTO ligands (
        id, name, pubchem_id, smiles_string, structure_file_path, structure_file_url,
        molecular_weight, logp, hbd, hba, rotatable_bonds, lipinski_compliant,
        preparation_status, preparation_settings, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
    `, [
      ligandId, name, pubchem_id, smiles_string, structure_file_path, structure_file_url,
      molecular_weight, logp, hbd, hba, rotatable_bonds, lipinski_compliant,
      preparation_status, JSON.stringify(preparation_settings), req.user.id
    ]);
    
    const [ligands] = await pool.execute(
      'SELECT * FROM ligands WHERE id = ?',
      [ligandId]
    );
    
    res.status(201).json(ligands[0]);
  } catch (error) {
    console.error('Create ligand error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
