const express = require('express');
const mysql = require('mysql2/promise');
const { v4: uuidv4 } = require('uuid');
const authenticateToken = require('../middleware/auth');
const path = require('path');
const { spawn } = require('child_process');
const { Worker } = require('worker_threads');

module.exports = (io) => {
  const router = express.Router();
  
  const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'newpass123',
    database: process.env.DB_NAME || 'moldock_pro',
    port: process.env.DB_PORT || 3306,
  };

  // Get all ligands for authenticated user
  router.get('/', authenticateToken, async (req, res) => {
    try {
      const pool = mysql.createPool(dbConfig);
      const [rows] = await pool.execute(
        'SELECT * FROM ligands WHERE created_by = ? ORDER BY created_at DESC',
        [req.user.id]
      );
      await pool.end();
      res.json(rows);
    } catch (error) {
      console.error('Get ligands error:', error);
      res.status(500).json({ error: 'Failed to fetch ligands' });
    }
  });

  // Create new ligand (without file columns)
  router.post('/', authenticateToken, async (req, res) => {
    try {
      const pool = mysql.createPool(dbConfig);
      const ligandId = uuidv4();
      
      const {
        name,
        pubchem_id = null,
        smiles_string = null,
        prepared_smiles = null,
        molecular_formula = null,
        molecular_weight = null,
        logp = null,
        hbd = null,
        hba = null,
        rotatable_bonds = null,
        tpsa = null,
        lipinski_compliant = false,
        description = null,
        preparation_status = 'pending',
        preparation_settings = {}
      } = req.body;

      const [result] = await pool.execute(
        `INSERT INTO ligands (
          id, name, pubchem_id, smiles_string, prepared_smiles, molecular_formula,
          molecular_weight, logp, hbd, hba, rotatable_bonds, tpsa, lipinski_compliant,
          description, preparation_status, preparation_settings, pdbqt, selected, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          ligandId, name, pubchem_id, smiles_string, prepared_smiles, molecular_formula,
          molecular_weight, logp, hbd, hba, rotatable_bonds, tpsa, lipinski_compliant,
          description, preparation_status, JSON.stringify(preparation_settings), null, false, req.user.id
        ]
      );

      await pool.end();
      res.status(201).json({ id: ligandId, message: 'Ligand created successfully' });
    } catch (error) {
      console.error('Create ligand error:', error);
      res.status(500).json({ error: 'Failed to create ligand' });
    }
  });

  // Update ligand (without file columns)
  router.put('/:id', authenticateToken, async (req, res) => {
    try {
      const pool = mysql.createPool(dbConfig);
      const { id } = req.params;
      
      const updateFields = [];
      const updateValues = [];
      
      // Only include defined values to avoid undefined binding
      const allowedFields = [
        'name', 'pubchem_id', 'smiles_string', 'prepared_smiles', 'molecular_formula',
        'molecular_weight', 'logp', 'hbd', 'hba', 'rotatable_bonds', 'tpsa', 
        'lipinski_compliant', 'description', 'preparation_status', 'preparation_settings', 'selected', 'pdbqt'
      ];
      
      allowedFields.forEach(field => {
        if (req.body[field] !== undefined) {
          updateFields.push(`${field} = ?`);
          if (field === 'preparation_settings') {
            updateValues.push(JSON.stringify(req.body[field]));
          } else {
            updateValues.push(req.body[field]);
          }
        }
      });

      if (updateFields.length === 0) {
        await pool.end();
        return res.status(400).json({ error: 'No valid fields to update' });
      }

      updateFields.push('updated_at = NOW()');
      updateValues.push(id, req.user.id);

      const [result] = await pool.execute(
        `UPDATE ligands SET ${updateFields.join(', ')} WHERE id = ? AND created_by = ?`,
        updateValues
      );

      await pool.end();
      
      if (result.affectedRows === 0) {
        return res.status(404).json({ error: 'Ligand not found' });
      }

      res.json({ message: 'Ligand updated successfully' });
    } catch (error) {
      console.error('Update ligand error:', error);
      res.status(500).json({ error: 'Failed to update ligand' });
    }
  });

  // Delete ligand
  router.delete('/:id', authenticateToken, async (req, res) => {
    try {
      const pool = mysql.createPool(dbConfig);
      const { id } = req.params;

      const [result] = await pool.execute(
        'DELETE FROM ligands WHERE id = ? AND created_by = ?',
        [id, req.user.id]
      );

      await pool.end();
      
      if (result.affectedRows === 0) {
        return res.status(404).json({ error: 'Ligand not found' });
      }

      res.json({ message: 'Ligand deleted successfully' });
    } catch (error) {
      console.error('Delete ligand error:', error);
      res.status(500).json({ error: 'Failed to delete ligand' });
    }
  });

  // Fetch ligand from PubChem
  router.post('/fetch-pubchem', authenticateToken, async (req, res) => {
    try {
      const { cid, name } = req.body;
      
      if (!cid) {
        return res.status(400).json({ error: 'PubChem CID is required' });
      }

      // Fetch SMILES only
      const smilesResponse = await fetch(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/property/CanonicalSMILES/JSON`);
      const smilesData = await smilesResponse.json();
      const smiles = smilesData.PropertyTable.Properties[0].CanonicalSMILES;

      // Save to database with pending status
      const pool = mysql.createPool(dbConfig);
      const ligandId = uuidv4();
      
      await pool.execute(
        `INSERT INTO ligands (
          id, name, pubchem_id, smiles_string, preparation_status, 
          preparation_settings, selected, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          ligandId, 
          name || `PubChem_${cid}`, 
          cid.toString(), 
          smiles, 
          'pending',
          JSON.stringify({}), 
          false, 
          req.user.id
        ]
      );

      await pool.end();
      res.status(201).json({ 
        id: ligandId, 
        name: name || `PubChem_${cid}`,
        pubchem_id: cid.toString(),
        smiles_string: smiles,
        preparation_status: 'pending'
      });
    } catch (error) {
      console.error('PubChem fetch error:', error);
      res.status(500).json({ error: 'Failed to fetch ligand from PubChem' });
    }
  });

  // Debug route to check database state
  router.get('/debug/state', authenticateToken, async (req, res) => {
    let pool;
    try {
      pool = mysql.createPool(dbConfig);
      
      // Get all ligands
      const [allLigands] = await pool.execute('SELECT * FROM ligands');
      
      // Get user's ligands
      const [userLigands] = await pool.execute(
        'SELECT * FROM ligands WHERE created_by = ?',
        [req.user.id]
      );
      
      // Get database info
      const [dbInfo] = await pool.execute('SELECT DATABASE() as db_name');
      
      await pool.end();
      
      res.json({
        database: dbInfo[0].db_name,
        total_ligands: allLigands.length,
        user_ligands: userLigands.length,
        user_id: req.user.id,
        all_ligands: allLigands,
        user_ligands_details: userLigands
      });
    } catch (error) {
      console.error('Debug state error:', error);
      if (pool) {
        await pool.end();
      }
      res.status(500).json({ 
        error: 'Failed to get debug state',
        details: error.message
      });
    }
  });

  // Process ligands
  router.post('/process', authenticateToken, async (req, res) => {
    console.log('[Ligand Processing] Starting ligand processing request');
    console.log('[Ligand Processing] Request body:', JSON.stringify(req.body, null, 2));
    
    const { ligand_ids, preparation_settings } = req.body;
    
    if (!ligand_ids || !Array.isArray(ligand_ids) || ligand_ids.length === 0) {
        console.error('[Ligand Processing] Invalid ligand_ids:', ligand_ids);
        return res.status(400).json({ error: 'Invalid ligand_ids' });
    }

    let pool;
    try {
      pool = mysql.createPool(dbConfig);
      
      console.log('[Ligand Processing] Fetching ligands from database:', ligand_ids);
      const [ligands] = await pool.execute(
          `SELECT * FROM ligands WHERE id IN (${ligand_ids.map(() => '?').join(',')}) AND created_by = ?`,
          [...ligand_ids, req.user.id]
      );
      console.log('[Ligand Processing] Found ligands:', ligands.length);

      if (ligands.length === 0) {
          console.error('[Ligand Processing] No ligands found for IDs:', ligand_ids);
          await pool.end();
          return res.status(404).json({ error: 'No ligands found' });
      }
      
      const summary = { total: ligands.length, successful: 0, failed: 0 };

      for (const ligand of ligands) {
          console.log(`[Ligand Processing] Processing ligand ${ligand.id}: ${ligand.name}`);
          console.log('[Ligand Processing] Ligand data:', JSON.stringify(ligand, null, 2));
          console.log('[Ligand Processing] Preparation settings:', JSON.stringify(preparation_settings, null, 2));

          try {
              // Update ligand status to processing
              await pool.execute(
                  `UPDATE ligands 
                   SET preparation_status = 'processing',
                       updated_at = NOW()
                   WHERE id = ?`,
                  [ligand.id]
              );

              // Create worker to run OpenBabel conversion
              console.log(`[Ligand Processing] Creating worker for ligand: ${ligand.id}`);
              const worker = new Worker(path.join(__dirname, '../workers/obabelWorker.js'), {
                  workerData: {
                      ligandSmiles: ligand.smiles_string,
                      outputFormat: preparation_settings.output_format || 'pdbqt'
                  }
              });

              // Handle worker messages
              worker.on('message', async (message) => {
                  console.log(`[Ligand Processing] Worker message for ligand ${ligand.id}:`, message);
                  
                  if (message.status === 'success') {
                      try {
                          // Update ligand in database with prepared content
                          await pool.execute(
                              `UPDATE ligands 
                               SET preparation_status = ?,
                                   pdbqt = ?,
                                   prepared_smiles = ?,
                                   updated_at = NOW()
                               WHERE id = ?`,
                              [
                                  'completed',
                                  message.pdbqtContent || null, // PDBQT content from worker
                                  message.preparedSmiles || null, // Prepared SMILES from worker (if any)
                                  ligand.id
                              ]
                          );
                          
                          console.log(`[Ligand Processing] Successfully processed ligand ${ligand.id}`);
                          summary.successful++;
                          // Emit socket event if needed
                          io.emit('ligand_processed', { ligandId: ligand.id, status: 'completed' });

                      } catch (error) {
                          console.error(`[Ligand Processing] Database update failed for ligand ${ligand.id}:`, error);
                          summary.failed++;
                          // Update ligand status to failed if DB update fails
                          await pool.execute(
                              `UPDATE ligands 
                               SET preparation_status = 'failed',
                                   preparation_status_details = ?,
                                   updated_at = NOW()
                               WHERE id = ?`,
                              [JSON.stringify({ error: `DB update failed: ${error.message}` }), ligand.id]
                          );
                      }
                  } else {
                      // Status is 'error' from worker
                      console.error(`[Ligand Processing] Failed to process ligand ${ligand.id}:`, message.error);
                      summary.failed++;
                      
                      // Update ligand status to failed
                      await pool.execute(
                          `UPDATE ligands 
                           SET preparation_status = 'failed',
                               preparation_status_details = ?,
                               updated_at = NOW()
                           WHERE id = ?`,
                          [JSON.stringify({ error: message.error }), ligand.id]
                      );
                      // Emit socket event if needed
                      io.emit('ligand_processed', { ligandId: ligand.id, status: 'failed', error: message.error });
                  }
              });
              
              // Handle worker errors
              worker.on('error', async (error) => {
                  console.error(`[Ligand Processing] Worker error for ligand ${ligand.id}:`, error);
                  summary.failed++;
                  
                  // Update ligand status to failed
                  await pool.execute(
                      `UPDATE ligands 
                       SET preparation_status = 'failed',
                           preparation_status_details = ?,
                           updated_at = NOW()
                       WHERE id = ?`,
                      [JSON.stringify({ error: error.message }), ligand.id]
                  );
                  io.emit('ligand_processed', { ligandId: ligand.id, status: 'failed', error: error.message });
              });
              
              // Handle worker exit
              worker.on('exit', (code) => {
                  console.log(`[Ligand Processing] Worker exit for ligand ${ligand.id} with code:`, code);
              });
              
          } catch (error) {
              console.error(`[Ligand Processing] Error processing ligand ${ligand.id}:`, error);
              summary.failed++;
              
              // Update ligand status to failed
              await pool.execute(
                  `UPDATE ligands 
                   SET preparation_status = 'failed',
                       preparation_status_details = ?,
                       updated_at = NOW()
                   WHERE id = ?`,
                  [JSON.stringify({ error: error.message }), ligand.id]
              );
              io.emit('ligand_processed', { ligandId: ligand.id, status: 'failed', error: error.message });
          }
      }
      
      // It's crucial to send the response after all workers have been spun up,
      // but the actual DB updates will happen asynchronously.
      // For a more robust solution, you might want to track worker completion
      // and send a final summary when all are done.
      res.json({ status: 'success', summary });
      
  } catch (error) {
      console.error('[Ligand Processing] Error:', error);
      if (pool) {
          await pool.end();
      }
      res.status(500).json({ error: error.message });
  }
});

  return router;
};
