const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { pool } = require('../config/database');
const authenticateToken = require('../middleware/auth');
const path = require('path');
const fs = require('fs').promises;
const axios = require('axios');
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

router.get('/files/:filename', authenticateToken, async (req, res) => {
  const { filename } = req.params;
  const filePath = path.join(__dirname, '../files', filename);

  try {
    await fs.access(filePath);
    res.download(filePath);
  } catch (error) {
    console.error('File download error:', error);
    res.status(404).json({ error: 'File not found' });
  }
});

// Create ligand
router.post('/', authenticateToken, async (req, res) => {
  const {
    name,
    pubchem_id = null,
    smiles_string = null,
    structure_file_path = null,
    structure_file_url = null,
    molecular_weight = null,
    logp = null,
    hbd = null,
    hba = null,
    rotatable_bonds = null,
    tpsa = null,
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
        molecular_weight, logp, hbd, hba, rotatable_bonds, tpsa, lipinski_compliant,
        preparation_status, preparation_settings, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
    `, [
      ligandId,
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
      tpsa,
      lipinski_compliant,
      preparation_status,
      JSON.stringify(preparation_settings),
      req.user.id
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
    pubchem_id = null,
    smiles_string = null,
    structure_file_path = null,
    structure_file_url = null,
    molecular_weight = null,
    logp = null,
    hbd = null,
    hba = null,
    rotatable_bonds = null,
    tpsa = null,
    lipinski_compliant = true,
    preparation_status = 'pending',
    preparation_settings = {}
  } = req.body;

  try {
    const [result] = await pool.execute(`
      UPDATE ligands SET 
        name = ?, pubchem_id = ?, smiles_string = ?, structure_file_path = ?, 
        structure_file_url = ?, molecular_weight = ?, logp = ?, hbd = ?, 
        hba = ?, rotatable_bonds = ?, tpsa = ?, lipinski_compliant = ?, 
        preparation_status = ?, preparation_settings = ?, updated_at = NOW()
      WHERE id = ? AND created_by = ?
    `, [
      name, pubchem_id, smiles_string, structure_file_path, structure_file_url,
      molecular_weight, logp, hbd, hba, rotatable_bonds, tpsa, lipinski_compliant,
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

  if (!cid || !/^\d+$/.test(cid)) {
    return res.status(400).json({ error: 'Valid PubChem CID is required' });
  }

  try {
    // Fetch from PubChem API
    const response = await axios.get(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/property/MolecularWeight,CanonicalSMILES,HBondDonorCount,HBondAcceptorCount,XLogP,RotatableBondCount/JSON`);
    const compound = response.data.PropertyTable.Properties[0];

    const ligandId = uuidv4();
    const ligandName = name || `PubChem CID ${cid}`;

    await pool.execute(`
      INSERT INTO ligands (
        id, name, pubchem_id, smiles_string, molecular_weight, logp, hbd, hba, rotatable_bonds,
        preparation_status, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, NOW(), NOW())
    `, [
      ligandId,
      ligandName,
      cid,
      compound.CanonicalSMILES,
      compound.MolecularWeight,
      compound.XLogP || null,
      compound.HBondDonorCount,
      compound.HBondAcceptorCount,
      compound.RotatableBondCount,
      req.user.id,
    ]);

    const [ligands] = await pool.execute('SELECT * FROM ligands WHERE id = ?', [ligandId]);
    res.status(201).json(ligands[0]);
  } catch (error) {
    console.error('Fetch PubChem ligand error:', error);
    res.status(500).json({ error: 'Failed to fetch from PubChem' });
  }
});

// Process ligands with molecular filters
router.post('/process', authenticateToken, async (req, res) => {
  const { ligand_ids, filters, preparation_settings } = req.body;
  const io = req.app.get('io'); // Access Socket.IO instance

  if (!ligand_ids || !Array.isArray(ligand_ids)) {
    return res.status(400).json({ error: 'Ligand IDs array is required' });
  }

  try {
    const results = [];
    const errors = [];

    const validFormats = ['SDF', 'MOL2', 'PDBQT'];
    if (preparation_settings && !validFormats.includes(preparation_settings.output_format)) {
      return res.status(400).json({ error: 'Invalid output format' });
    }

    let filterQuery = '';
    const filterParams = [];
    if (filters) {
      const conditions = [];
      if (filters.mw_min) {
        conditions.push('molecular_weight >= ?');
        filterParams.push(Number(filters.mw_min));
      }
      if (filters.mw_max) {
        conditions.push('molecular_weight <= ?');
        filterParams.push(Number(filters.mw_max));
      }
      if (filters.logp_min) {
        conditions.push('logp >= ?');
        filterParams.push(Number(filters.logp_min));
      }
      if (filters.logp_max) {
        conditions.push('logp <= ?');
        filterParams.push(Number(filters.logp_max));
      }
      if (filters.hbd_max) {
        conditions.push('hbd <= ?');
        filterParams.push(Number(filters.hbd_max));
      }
      if (filters.hba_max) {
        conditions.push('hba <= ?');
        filterParams.push(Number(filters.hba_max));
      }
      if (filters.rotatable_bonds_max) {
        conditions.push('rotatable_bonds <= ?');
        filterParams.push(Number(filters.rotatable_bonds_max));
      }
      if (filters.lipinski_compliant) {
        conditions.push('lipinski_compliant = ?');
        filterParams.push(true);
      }
      if (conditions.length > 0) {
        filterQuery = 'AND ' + conditions.join(' AND ');
      }
    }

    for (const ligandId of ligand_ids) {
      try {
        const [ligands] = await pool.execute(
          `SELECT * FROM ligands WHERE id = ? AND created_by = ? ${filterQuery}`,
          [ligandId, req.user.id, ...filterParams]
        );

        if (ligands.length === 0) {
          errors.push({
            ligand_id: ligandId,
            error: 'Ligand not found or does not meet filter criteria',
          });
          continue;
        }

        await pool.execute(
          'UPDATE ligands SET preparation_status = ?, preparation_settings = ? WHERE id = ? AND created_by = ?',
          ['processing', JSON.stringify(preparation_settings || {}), ligandId, req.user.id]
        );

        io.to(req.user.id).emit('ligandStatusUpdate', {
          ligand_id: ligandId,
          status: 'processing',
        });

        // Simulate processing (replace with OpenBabel/RDKit logic)
        setTimeout(async () => {
          try {
            const outputFile = `${ligandId}.${preparation_settings?.output_format?.toLowerCase() || 'sdf'}`;
            await pool.execute(
              'UPDATE ligands SET preparation_status = ?, structure_file_path = ? WHERE id = ? AND created_by = ?',
              ['completed', outputFile, ligandId, req.user.id]
            );
            io.to(req.user.id).emit('ligandStatusUpdate', {
              ligand_id: ligandId,
              status: 'completed',
            });
          } catch (error) {
            console.error('Error processing ligand:', error);
            await pool.execute(
              'UPDATE ligands SET preparation_status = ? WHERE id = ? AND created_by = ?',
              ['failed', ligandId, req.user.id]
            );
            io.to(req.user.id).emit('ligandStatusUpdate', {
              ligand_id: ligandId,
              status: 'failed',
            });
          }
        }, 2000);

        results.push({
          ligand_id: ligandId,
          message: 'Ligand processing started successfully',
        });
      } catch (error) {
        errors.push({
          ligand_id: ligandId,
          error: error.message,
        });
      }
    }

    res.json({ results, errors });
  } catch (error) {
    console.error('Process ligands error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Calculate molecular properties
router.post('/calculate-properties', authenticateToken, async (req, res) => {
  const { ligand_ids } = req.body;

  if (!ligand_ids || !Array.isArray(ligand_ids)) {
    return res.status(400).json({ error: 'Ligand IDs array is required' });
  }

  try {
    const results = [];
    const errors = [];

    for (const ligandId of ligand_ids) {
      try {
        const [ligands] = await pool.execute(
          'SELECT * FROM ligands WHERE id = ? AND created_by = ?',
          [ligandId, req.user.id]
        );

        if (ligands.length === 0) {
          errors.push({
            ligand_id: ligandId,
            error: 'Ligand not found',
          });
          continue;
        }

        const ligand = ligands[0];
        
        // Mock molecular property calculations (replace with RDKit/OpenBabel)
        let calculatedProps = {};
        
        if (ligand.smiles_string) {
          // Simulate property calculations based on SMILES
          const smilesLength = ligand.smiles_string.length;
          calculatedProps = {
            molecular_weight: ligand.molecular_weight || (smilesLength * 12 + Math.random() * 100),
            logp: ligand.logp || (Math.random() * 6 - 1),
            hbd: ligand.hbd || Math.floor(Math.random() * 6),
            hba: ligand.hba || Math.floor(Math.random() * 11),
            rotatable_bonds: ligand.rotatable_bonds || Math.floor(Math.random() * 11),
            tpsa: ligand.tpsa || (Math.random() * 200),
            lipinski_compliant: true
          };
          
          // Check Lipinski compliance
          calculatedProps.lipinski_compliant = (
            calculatedProps.molecular_weight <= 500 &&
            calculatedProps.logp <= 5 &&
            calculatedProps.hbd <= 5 &&
            calculatedProps.hba <= 10
          );
        }

        // Update ligand with calculated properties
        await pool.execute(`
          UPDATE ligands SET 
            molecular_weight = ?, logp = ?, hbd = ?, hba = ?, 
            rotatable_bonds = ?, tpsa = ?, lipinski_compliant = ?, updated_at = NOW()
          WHERE id = ? AND created_by = ?
        `, [
          calculatedProps.molecular_weight,
          calculatedProps.logp,
          calculatedProps.hbd,
          calculatedProps.hba,
          calculatedProps.rotatable_bonds,
          calculatedProps.tpsa,
          calculatedProps.lipinski_compliant,
          ligandId,
          req.user.id
        ]);

        results.push({
          ligand_id: ligandId,
          properties: calculatedProps,
          message: 'Properties calculated successfully',
        });
      } catch (error) {
        errors.push({
          ligand_id: ligandId,
          error: error.message,
        });
      }
    }

    res.json({ results, errors });
  } catch (error) {
    console.error('Calculate properties error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
