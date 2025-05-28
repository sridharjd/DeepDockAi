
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

// Get single ligand
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const [ligands] = await pool.execute(
      'SELECT * FROM ligands WHERE id = ? AND created_by = ?',
      [req.params.id, req.user.id]
    );
    
    if (ligands.length === 0) {
      return res.status(404).json({ error: 'Ligand not found' });
    }
    
    res.json(ligands[0]);
  } catch (error) {
    console.error('Get ligand error:', error);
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

// Update ligand
router.put('/:id', authenticateToken, async (req, res) => {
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
    lipinski_compliant,
    preparation_status,
    preparation_settings
  } = req.body;

  try {
    const [result] = await pool.execute(`
      UPDATE ligands SET 
        name = ?, pubchem_id = ?, smiles_string = ?, structure_file_path = ?, 
        structure_file_url = ?, molecular_weight = ?, logp = ?, hbd = ?, 
        hba = ?, rotatable_bonds = ?, lipinski_compliant = ?, 
        preparation_status = ?, preparation_settings = ?, updated_at = NOW()
      WHERE id = ? AND created_by = ?
    `, [
      name, pubchem_id, smiles_string, structure_file_path, structure_file_url,
      molecular_weight, logp, hbd, hba, rotatable_bonds, lipinski_compliant,
      preparation_status, JSON.stringify(preparation_settings), req.params.id, req.user.id
    ]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Ligand not found' });
    }

    const [ligands] = await pool.execute(
      'SELECT * FROM ligands WHERE id = ?',
      [req.params.id]
    );
    
    res.json(ligands[0]);
  } catch (error) {
    console.error('Update ligand error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete ligand
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const [result] = await pool.execute(
      'DELETE FROM ligands WHERE id = ? AND created_by = ?',
      [req.params.id, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Ligand not found' });
    }

    res.json({ message: 'Ligand deleted successfully' });
  } catch (error) {
    console.error('Delete ligand error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Fetch ligand from PubChem by CID
router.post('/fetch-pubchem', authenticateToken, async (req, res) => {
  const { cid, name } = req.body;

  if (!cid) {
    return res.status(400).json({ error: 'PubChem CID is required' });
  }

  try {
    // This would typically fetch from PubChem API
    // For now, we'll create a placeholder
    const ligandId = uuidv4();
    const ligandName = name || `PubChem CID ${cid}`;
    
    await pool.execute(`
      INSERT INTO ligands (
        id, name, pubchem_id, preparation_status, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, 'pending', ?, NOW(), NOW())
    `, [ligandId, ligandName, cid, req.user.id]);
    
    const [ligands] = await pool.execute(
      'SELECT * FROM ligands WHERE id = ?',
      [ligandId]
    );
    
    res.status(201).json(ligands[0]);
  } catch (error) {
    console.error('Fetch PubChem ligand error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Process ligands with molecular filters
router.post('/process', authenticateToken, async (req, res) => {
  const { ligand_ids, filters } = req.body;

  if (!ligand_ids || !Array.isArray(ligand_ids)) {
    return res.status(400).json({ error: 'Ligand IDs array is required' });
  }

  try {
    const results = [];
    const errors = [];

    for (const ligandId of ligand_ids) {
      try {
        // Update ligand status to processing
        await pool.execute(
          'UPDATE ligands SET preparation_status = ? WHERE id = ? AND created_by = ?',
          ['processing', ligandId, req.user.id]
        );

        // Simulate processing (would be actual molecular processing)
        setTimeout(async () => {
          try {
            await pool.execute(
              'UPDATE ligands SET preparation_status = ? WHERE id = ? AND created_by = ?',
              ['completed', ligandId, req.user.id]
            );
          } catch (error) {
            console.error('Error updating ligand status:', error);
          }
        }, 2000);

        results.push({
          ligand_id: ligandId,
          message: 'Ligand processing started successfully'
        });
      } catch (error) {
        errors.push({
          ligand_id: ligandId,
          error: error.message
        });
      }
    }

    res.json({ results, errors });
  } catch (error) {
    console.error('Process ligands error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
