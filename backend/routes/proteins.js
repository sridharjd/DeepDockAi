
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { pool } = require('../config/database');
const authenticateToken = require('../middleware/auth');

const router = express.Router();

// Get all proteins for user
router.get('/', authenticateToken, async (req, res) => {
  try {
    const [proteins] = await pool.execute(
      'SELECT * FROM proteins WHERE created_by = ? ORDER BY created_at DESC',
      [req.user.id]
    );
    
    res.json(proteins);
  } catch (error) {
    console.error('Get proteins error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create protein
router.post('/', authenticateToken, async (req, res) => {
  const {
    name,
    pdb_id,
    description,
    structure_file_path,
    structure_file_url,
    preparation_status = 'pending',
    preparation_settings = {}
  } = req.body;

  if (!name) {
    return res.status(400).json({ error: 'Protein name is required' });
  }

  try {
    const proteinId = uuidv4();
    
    // Convert undefined to null for optional fields
    const safePdbId = pdb_id ?? null; // Use nullish coalescing operator
    const safeDescription = description ?? null;
    const safeStructureFilePath = structure_file_path ?? null;
    const safeStructureFileUrl = structure_file_url ?? null;

    await pool.execute(`
      INSERT INTO proteins (
        id, name, pdb_id, description, structure_file_path, structure_file_url,
        preparation_status, preparation_settings, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
    `, [
      proteinId,
      name,
      safePdbId,
      safeDescription,
      safeStructureFilePath,
      safeStructureFileUrl,
      preparation_status,
      JSON.stringify(preparation_settings),
      req.user.id
    ]);
    
    const [proteins] = await pool.execute(
      'SELECT * FROM proteins WHERE id = ?',
      [proteinId]
    );
    
    res.status(201).json(proteins[0]);
  } catch (error) {
    console.error('Create protein error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update protein
router.put('/:id', authenticateToken, async (req, res) => {
  const { id } = req.params;
  const updates = req.body;

  try {
    // Check if protein belongs to user
    const [proteins] = await pool.execute(
      'SELECT id FROM proteins WHERE id = ? AND created_by = ?',
      [id, req.user.id]
    );

    if (proteins.length === 0) {
      return res.status(404).json({ error: 'Protein not found' });
    }

    const updateFields = [];
    const updateValues = [];

    Object.keys(updates).forEach(key => {
      if (key !== 'id' && key !== 'created_by' && key !== 'created_at') {
        updateFields.push(`${key} = ?`);
        updateValues.push(typeof updates[key] === 'object' ? JSON.stringify(updates[key]) : updates[key]);
      }
    });

    if (updateFields.length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    updateFields.push('updated_at = NOW()');
    updateValues.push(id, req.user.id);

    await pool.execute(
      `UPDATE proteins SET ${updateFields.join(', ')} WHERE id = ? AND created_by = ?`,
      updateValues
    );

    const [updatedProteins] = await pool.execute(
      'SELECT * FROM proteins WHERE id = ?',
      [id]
    );

    res.json(updatedProteins[0]);
  } catch (error) {
    console.error('Update protein error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete protein
router.delete('/:id', authenticateToken, async (req, res) => {
  const { id } = req.params;

  try {
    const [result] = await pool.execute(
      'DELETE FROM proteins WHERE id = ? AND created_by = ?',
      [id, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Protein not found' });
    }

    res.json({ message: 'Protein deleted successfully' });
  } catch (error) {
    console.error('Delete protein error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
