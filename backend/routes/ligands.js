const express = require('express');
const mysql = require('mysql2/promise');
const { v4: uuidv4 } = require('uuid');
const authenticateToken = require('../middleware/auth');
const path = require('path');
const { spawn } = require('child_process');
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
          description, preparation_status, preparation_settings, selected, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          ligandId, name, pubchem_id, smiles_string, prepared_smiles, molecular_formula,
          molecular_weight, logp, hbd, hba, rotatable_bonds, tpsa, lipinski_compliant,
          description, preparation_status, JSON.stringify(preparation_settings), false, req.user.id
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

          // Call the Python ligand RDKit processor (Python 3) for properties and 3D conformer
          const python3Executable = 'python';
          const ligandRdkitProcessorScript = path.join(__dirname, '../python/ligand_rdkit_processor.py');
          const ligandDataJson = JSON.stringify(ligand);
          const prepSettingsJson = JSON.stringify(preparation_settings || {});
          const rdkitOutDir = path.resolve(__dirname, '..', 'prepared_ligand', ligand.id, 'rdkit');
          fs.mkdirSync(rdkitOutDir, { recursive: true });

          const rdkitArgs = [
            ligandRdkitProcessorScript,
            '--ligand', ligandDataJson,
            '--settings', prepSettingsJson
          ];

          let rdkitResult = {};
          let rdkitPdbFile = '';
          try {
            const rdkitProc = spawn(python3Executable, rdkitArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
            let rdkitStdout = '';
            let rdkitStderr = '';
            rdkitProc.stdout.on('data', (data) => { rdkitStdout += data.toString(); });
            rdkitProc.stderr.on('data', (data) => { rdkitStderr += data.toString(); });
            await new Promise((resolve, reject) => {
              rdkitProc.on('close', (code) => {
                if (code !== 0) {
                  reject(new Error('RDKit processor failed: ' + rdkitStderr));
                } else {
                  try {
                    rdkitResult = JSON.parse(rdkitStdout);
                    rdkitPdbFile = rdkitResult.pdb_file;
                    resolve();
                  } catch (e) {
                    reject(new Error('Failed to parse RDKit output: ' + rdkitStdout));
                  }
                }
              });
              rdkitProc.on('error', reject);
            });
          } catch (err) {
            console.error('RDKit processor error:', err);
            await connection.query(
              'UPDATE ligands SET preparation_status = ?, updated_at = NOW() WHERE id = ?',
              ['failed', ligand.id]
            );
            summary.failed++;
            io.emit('ligand_processed', { ligandId: ligand.id, status: 'failed', error: err.message });
            continue;
          }

          // Call the Python ligand processor (MGLTools Python 2) for PDBQT, using RDKit PDB as input
          const mgltoolsPython = 'C:\\Program Files (x86)\\MGLTools-1.5.7\\python.exe';
          const ligandProcessorScript = path.join(__dirname, '../python/ligand_processor.py');
          const pdbqtOutDir = path.resolve(__dirname, '..', 'prepared_ligand', ligand.id, 'mgltools');
          fs.mkdirSync(pdbqtOutDir, { recursive: true });
          const pdbqtOutputFile = path.join(pdbqtOutDir, `${ligand.id}_prepared.pdbqt`);
          const obabelPath = 'C:\\Program Files (x86)\\MGLTools-1.5.7\\OpenBabel-2.3.2\\obabel.exe';

          let ligandProcessorArgs;
          if (rdkitPdbFile && fs.existsSync(rdkitPdbFile)) {
            ligandProcessorArgs = [
              ligandProcessorScript,
              '--pdb', rdkitPdbFile,
              '--ligand-name', ligand.id,
              '--output', pdbqtOutputFile,
              '--obabel-path', obabelPath
            ];
          } else {
            // fallback to SMILES->OpenBabel->PDBQT
            ligandProcessorArgs = [
              ligandProcessorScript,
              '--smiles', ligand.smiles_string,
              '--ligand-name', ligand.id,
              '--output', pdbqtOutputFile,
              '--obabel-path', obabelPath
            ];
          }

          let pdbqtResult = {};
          try {
            const pdbqtProc = spawn(mgltoolsPython, ligandProcessorArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
            let pdbqtStdout = '';
            let pdbqtStderr = '';
            pdbqtProc.stdout.on('data', (data) => { pdbqtStdout += data.toString(); });
            pdbqtProc.stderr.on('data', (data) => { pdbqtStderr += data.toString(); });
            await new Promise((resolve, reject) => {
              pdbqtProc.on('close', (code) => {
                if (code !== 0) {
                  reject(new Error('Ligand processor (MGLTools) failed: ' + pdbqtStderr));
                } else {
                  try {
                    pdbqtResult = JSON.parse(pdbqtStdout);
                    resolve();
                  } catch (e) {
                    reject(new Error('Failed to parse ligand processor output: ' + pdbqtStdout));
                  }
                }
              });
              pdbqtProc.on('error', reject);
            });
          } catch (err) {
            console.error('Ligand processor (MGLTools) error:', err);
            await connection.query(
              'UPDATE ligands SET preparation_status = ?, updated_at = NOW() WHERE id = ?',
              ['failed', ligand.id]
            );
            summary.failed++;
            io.emit('ligand_processed', { ligandId: ligand.id, status: 'failed', error: err.message });
            continue;
          }

          // Merge results and update DB
          if (rdkitResult.status === 'success' && pdbqtResult.status === 'success') {
            const propertiesToUpdate = rdkitResult.properties || {};
            await connection.query(
              'UPDATE ligands SET preparation_status = ?, prepared_smiles = ?, prepared_pdbqt_path = ?, molecular_formula = ?, molecular_weight = ?, logp = ?, hbd = ?, hba = ?, rotatable_bonds = ?, tpsa = ?, lipinski_compliant = ?, updated_at = NOW() WHERE id = ?',
              [
                'completed',
                ligand.smiles_string,
                pdbqtResult.output_file || null,
                propertiesToUpdate.molecular_formula || null,
                propertiesToUpdate.molecular_weight || null,
                propertiesToUpdate.logP || null,
                propertiesToUpdate.hbd || null,
                propertiesToUpdate.hba || null,
                propertiesToUpdate.rotatable_bonds || null,
                propertiesToUpdate.tpsa || null,
                propertiesToUpdate.lipinski_compliant || false,
                ligand.id
              ]
            );
            summary.successful++;
            io.emit('ligand_processed', {
              ligandId: ligand.id,
              status: 'completed',
              properties: propertiesToUpdate,
              prepared_pdbqt_path: pdbqtResult.output_file || null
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
              error: (rdkitResult.error || pdbqtResult.error || 'Unknown error')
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

  return router;
};
