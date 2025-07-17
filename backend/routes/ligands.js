const express = require('express');
const mysql = require('mysql2/promise');
const { v4: uuidv4 } = require('uuid');
const authenticateToken = require('../middleware/auth');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { Worker } = require('worker_threads');
const { pool } = require('../config/database'); // Fix database import path
const fs = require('fs');

module.exports = (io, openBabelPath) => {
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
      let ligandId = uuidv4();
      let {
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

      // If SMILES provided, standardize and calculate properties first
      if (smiles_string) {
        const python3Executable = 'python';
        const ligandRdkitScript = path.join(__dirname, '../python/ligand_rdkit_processor.py');
        const args = [ligandRdkitScript, '--smiles', smiles_string, '--properties-only'];
        const proc = spawnSync(python3Executable, args, { encoding: 'utf-8' });
        if (proc.error) throw proc.error;
        if (proc.status !== 0) {
          await pool.end();
          return res.status(400).json({ error: 'RDKit error', details: proc.stderr || proc.stdout });
        }
        const result = JSON.parse(proc.stdout);
        if (result.status !== 'success') {
          await pool.end();
          return res.status(400).json({ error: 'RDKit error', details: result.error });
        }
        // Block if MW > 500
        if (result.properties && result.properties.molecular_weight > 500) {
          await pool.end();
          return res.status(400).json({ error: 'Molecular weight exceeds 500. Ligand not allowed.' });
        }
        // Use standardized SMILES and properties
        smiles_string = result.standardized_smiles;
        molecular_formula = result.properties.molecular_formula;
        molecular_weight = result.properties.molecular_weight;
        logp = result.properties.logP;
        hbd = result.properties.hbd;
        hba = result.properties.hba;
        rotatable_bonds = result.properties.rotatable_bonds;
        tpsa = result.properties.tpsa;
        lipinski_compliant = result.properties.lipinski_compliant;
      }

      // Check for existing ligand by pubchem_id and created_by (pending status)
      let existingRows = [];
      if (pubchem_id) {
        [existingRows] = await pool.execute(
          'SELECT id FROM ligands WHERE pubchem_id = ? AND created_by = ? AND preparation_status = "pending"',
          [pubchem_id, req.user.id]
        );
      }
      // Fallback: try by id if pubchem_id not present or not found
      if ((!pubchem_id || existingRows.length === 0) && req.body.id) {
        [existingRows] = await pool.execute(
          'SELECT id FROM ligands WHERE id = ? AND created_by = ? AND preparation_status = "pending"',
          [req.body.id, req.user.id]
        );
      }

      if (existingRows && existingRows.length > 0) {
        // Update the existing row
        ligandId = existingRows[0].id;
        console.log(`[LIGAND DEBUG] Updating existing ligand row: id=${ligandId}, pubchem_id=${pubchem_id}, user=${req.user.id}`);
        await pool.execute(
          `UPDATE ligands SET
            name = ?, smiles_string = ?, prepared_smiles = ?, molecular_formula = ?,
            molecular_weight = ?, logp = ?, hbd = ?, hba = ?, rotatable_bonds = ?, tpsa = ?,
            lipinski_compliant = ?, description = ?, preparation_status = ?, preparation_settings = ?, selected = ?, updated_at = NOW()
            WHERE id = ?`,
          [
            name, smiles_string, prepared_smiles, molecular_formula,
            molecular_weight, logp, hbd, hba, rotatable_bonds, tpsa, lipinski_compliant,
            description, preparation_status, JSON.stringify(preparation_settings), false, ligandId
          ]
        );
        await pool.end();
        console.log(`[LIGAND DEBUG] Ligand updated: id=${ligandId}`);
        return res.status(200).json({ id: ligandId, message: 'Ligand updated successfully' });
      } else {
        // Insert as before if not found
        console.log(`[LIGAND DEBUG] Inserting new ligand row: pubchem_id=${pubchem_id}, user=${req.user.id}`);
        await pool.execute(
          `INSERT INTO ligands (
            id, name, pubchem_id, smiles_string, prepared_smiles, molecular_formula,
            molecular_weight, logp, hbd, hba, rotatable_bonds, tpsa, lipinski_compliant,
            description, preparation_status, preparation_settings, selected, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            ligandId, name, pubchem_id, smiles_string, prepared_smiles, molecular_formula,
            molecular_weight, logp, hbd, hba, rotatable_bonds, tpsa, lipinski_compliant,
            description, preparation_status, JSON.stringify(preparation_settings), false, req.user.id
          ]
        );
        await pool.end();
        console.log(`[LIGAND DEBUG] Ligand inserted: id=${ligandId}`);
        return res.status(201).json({ id: ligandId, message: 'Ligand created successfully' });
      }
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
        'lipinski_compliant', 'description', 'preparation_status', 'preparation_settings', 'selected'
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
      const cascade = req.query.cascade === 'true';

      if (cascade) {
        // Delete docking results first
        await pool.execute('DELETE FROM docking_results WHERE ligand_id = ?', [id]);
      }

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
      if (error.code === 'ER_ROW_IS_REFERENCED_2') {
        return res.status(409).json({ error: 'This ligand has docking results. To delete, confirm cascade delete.' });
      }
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
      const smilesResponse = await fetch(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/property/SMILES/JSON`);
      const smilesData = await smilesResponse.json();

      if (
        !smilesData.PropertyTable ||
        !Array.isArray(smilesData.PropertyTable.Properties) ||
        !smilesData.PropertyTable.Properties[0] ||
        !smilesData.PropertyTable.Properties[0].SMILES
      ) {
        return res.status(400).json({ error: 'PubChem returned no SMILES for this CID. Please check the CID and try again.' });
      }

      const smiles = smilesData.PropertyTable.Properties[0].SMILES;

      // Save to database with pending status
      const pool = mysql.createPool(dbConfig);
      const ligandId = uuidv4();
      console.log(`[LIGAND DEBUG] Inserting new ligand from PubChem: id=${ligandId}, pubchem_id=${cid}, user=${req.user.id}, smiles=${smiles}`);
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
      console.log(`[LIGAND DEBUG] PubChem ligand inserted: id=${ligandId}`);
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

    const connection = await pool.getConnection();
    try {
      console.log('[Ligand Processing] Fetching ligands from database:', ligand_ids);
      const [ligands] = await connection.query(
        `SELECT * FROM ligands WHERE id IN (${ligand_ids.map(() => '?').join(',')}) AND created_by = ?`,
        [...ligand_ids, req.user.id]
      );
      console.log('[Ligand Processing] Found ligands:', ligands.length);

      if (ligands.length === 0) {
        console.error('[Ligand Processing] No ligands found for IDs:', ligand_ids);
        return res.status(404).json({ error: 'No ligands found' });
      }

      const summary = { total: ligands.length, successful: 0, failed: 0 };

      for (const ligand of ligands) {
        console.log(`[Ligand Processing] Processing ligand ${ligand.id}: ${ligand.name}`);
        try {
          // Update ligand status to processing
          await connection.query(
            'UPDATE ligands SET preparation_status = ?, updated_at = NOW() WHERE id = ?',
            ['processing', ligand.id]
          );

          // Call the Python ligand processor (Python2) for the full pipeline
          const python2Executable = 'python';
          const ligandProcessorScript = path.join(__dirname, '../python/ligand_processor.py');
          const obabelPath = 'C:\\Program Files (x86)\\MGLTools-1.5.7\\OpenBabel-2.3.2\\obabel.exe';
          const preparedLigandDir = path.resolve(__dirname, '..', 'prepared_ligand');
          if (!fs.existsSync(preparedLigandDir)) fs.mkdirSync(preparedLigandDir, { recursive: true });
          const pdbOutputFile = path.join(preparedLigandDir, `${ligand.id}_prepared.pdb`);
          const pdbqtOutputFile = path.join(preparedLigandDir, `${ligand.id}_prepared.pdbqt`);
          const ligandProcessorArgs = [
            ligandProcessorScript,
            '--smiles', ligand.smiles_string,
            '--ligand-name', ligand.id,
            '--output-pdb', pdbOutputFile,
            '--output-pdbqt', pdbqtOutputFile,
            '--obabel-path', obabelPath
          ];
          let processorResult = {};
          try {
            const proc = spawn(python2Executable, ligandProcessorArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
            let stdout = '';
            let stderr = '';
            proc.stdout.on('data', (data) => { stdout += data.toString(); });
            proc.stderr.on('data', (data) => { stderr += data.toString(); });
            await new Promise((resolve, reject) => {
              proc.on('close', (code) => {
                if (code !== 0) {
                  reject(new Error('Ligand processor failed: ' + stderr));
                } else {
                  try {
                    processorResult = JSON.parse(stdout);
                    resolve();
                  } catch (e) {
                    reject(new Error('Failed to parse ligand processor output: ' + stdout));
                  }
                }
              });
              proc.on('error', reject);
            });
          } catch (err) {
            console.error('Ligand processor error:', err);
            await connection.query(
              'UPDATE ligands SET preparation_status = ?, updated_at = NOW() WHERE id = ?',
              ['failed', ligand.id]
            );
            summary.failed++;
            io.emit('ligand_processed', { ligandId: ligand.id, status: 'failed', error: err.message });
            continue;
          }
          // Merge results and update DB
          if (processorResult.status === 'success') {
              // --- RDKit property calculation step ---
              const python3Executable = 'python'; // or 'python3' if needed
              const ligandRdkitScript = path.join(__dirname, '../python/ligand_rdkit_processor.py');
              const sdfOutputFile = path.join(preparedLigandDir, `${ligand.id}_prepared.sdf`);
              const rdkitPdbOutputFile = path.join(preparedLigandDir, `${ligand.id}_rdkit.pdb`);
              const rdkitArgs = [
                ligandRdkitScript,
                '--smiles', ligand.smiles_string,
                '--ligand-name', ligand.id,
                '--sdf-file', sdfOutputFile,
                '--pdb-file', rdkitPdbOutputFile
              ];
              let rdkitResult = {};
              try {
                const proc = spawn(python3Executable, rdkitArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
                let stdout = '';
                let stderr = '';
                proc.stdout.on('data', (data) => { stdout += data.toString(); });
                proc.stderr.on('data', (data) => { stderr += data.toString(); });
                await new Promise((resolve, reject) => {
                  proc.on('close', (code) => {
                    if (code !== 0) {
                      reject(new Error('RDKit processor failed: ' + stderr));
                    } else {
                      try {
                        rdkitResult = JSON.parse(stdout);
                        resolve();
                      } catch (e) {
                        reject(new Error('Failed to parse RDKit processor output: ' + stdout));
                      }
                    }
                  });
                  proc.on('error', reject);
                });
                if (rdkitResult.status === 'success' && rdkitResult.properties) {
                  await connection.query(
                    'UPDATE ligands SET molecular_formula=?, molecular_weight=?, logp=?, hbd=?, hba=?, rotatable_bonds=?, tpsa=?, lipinski_compliant=?, updated_at=NOW() WHERE id=?',
                    [
                      rdkitResult.properties.molecular_formula,
                      rdkitResult.properties.molecular_weight,
                      rdkitResult.properties.logP,
                      rdkitResult.properties.hbd,
                      rdkitResult.properties.hba,
                      rdkitResult.properties.rotatable_bonds,
                      rdkitResult.properties.tpsa,
                      rdkitResult.properties.lipinski_compliant,
                      ligand.id
                    ]
                  );
                } else {
                  console.error('RDKit property calculation failed or returned no properties:', rdkitResult);
                }
              } catch (err) {
                console.error('RDKit property calculation error:', err);
                // Optionally: mark as failed or just log
              }
              // --- End RDKit property calculation step ---
              await connection.query(
              'UPDATE ligands SET preparation_status = ?, prepared_smiles = ?, prepared_pdb_path = ?, prepared_pdbqt_path = ?, updated_at = NOW() WHERE id = ?',
                [
                  'completed',
                ligand.smiles_string,
                processorResult.output_pdb || null,
                processorResult.output_pdbqt || null,
                  ligand.id
                ]
              );
              // --- Delete SDF and RDKit PDB files ---
              try {
                if (fs.existsSync(sdfOutputFile)) fs.unlinkSync(sdfOutputFile);
                if (fs.existsSync(rdkitPdbOutputFile)) fs.unlinkSync(rdkitPdbOutputFile);
              } catch (delErr) {
                console.error('Error deleting temporary SDF or RDKit PDB file:', delErr);
              }
              // --- End delete step ---
              summary.successful++;
              io.emit('ligand_processed', { 
                ligandId: ligand.id, 
                status: 'completed', 
              prepared_pdb_path: processorResult.output_pdb || null,
              prepared_pdbqt_path: processorResult.output_pdbqt || null
              });
            } else {
            await connection.query(
              'UPDATE ligands SET preparation_status = ?, updated_at = NOW() WHERE id = ?',
              ['failed', ligand.id]
            );
            summary.failed++;
            io.emit('ligand_processed', {
              ligandId: ligand.id,
              status: 'failed',
              error: (processorResult.error || 'Unknown error')
          });
            }
        } catch (error) {
          console.error(`Error processing ligand ${ligand.id}:`, error);
          summary.failed++;
          await connection.query(
            'UPDATE ligands SET preparation_status = ?, updated_at = NOW() WHERE id = ?',
            ['failed', ligand.id]
          );
          io.emit('ligand_processed', { ligandId: ligand.id, status: 'failed', error: error.message });
        }
      }

      res.json({ status: 'success', summary });
    } catch (error) {
      console.error('[Ligand Processing] Error:', error);
      res.status(500).json({ error: error.message });
    } finally {
      if (connection) connection.release();
    }
  });

  // Calculate properties and standardize ligand (RDKit)
  router.post('/calculate-properties', authenticateToken, async (req, res) => {
    try {
      const { smiles } = req.body;
      if (!smiles) return res.status(400).json({ error: 'SMILES is required' });
      const python3Executable = 'python';
      const ligandRdkitScript = path.join(__dirname, '../python/ligand_rdkit_processor.py');
      const args = [ligandRdkitScript, '--smiles', smiles, '--properties-only'];
      const proc = spawnSync(python3Executable, args, { encoding: 'utf-8' });
      if (proc.error) throw proc.error;
      if (proc.status !== 0) {
        return res.status(400).json({ error: 'RDKit error', details: proc.stderr || proc.stdout });
      }
      const result = JSON.parse(proc.stdout);
      if (result.status !== 'success') {
        return res.status(400).json({ error: 'RDKit error', details: result.error });
      }
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  return router;
};
