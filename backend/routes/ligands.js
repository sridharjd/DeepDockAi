const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { pool } = require('../config/database');
const authenticateToken = require('../middleware/auth');
const path = require('path');
const fs = require('fs').promises;
const axios = require('axios');
const { Worker } = require('worker_threads');
const { spawn } = require('child_process');
const multer = require('multer');
const xlsx = require('xlsx');

const router = express.Router();

// Configure multer for file uploads
const upload = multer({ dest: 'uploads/' });

// Add Python configuration
const PYTHON_PATH = process.env.PYTHON_PATH || 'python'; // Can be overridden by environment variable
const PYTHON_SCRIPT_PATH = path.join(__dirname, '../python/ligand_processor.py');

// Utility: Fetch compound data from PubChem
async function fetchCompoundData(cids) {
  try {
    const promises = cids.map(async (cid) => {
      try {
        const response = await axios.get(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/JSON`, {
          headers: {
            'Accept': 'application/json'
          }
        });

        if (!response.data || !response.data.PC_Compounds || !response.data.PC_Compounds[0]) {
          throw new Error(`CID ${cid} not found in PubChem`);
        }

        const compound = response.data.PC_Compounds[0];
        const props = compound.props || [];

        // Extract properties
        const smiles = props.find(p => p.urn.label === 'SMILES')?.value?.sval;
        const iupacName = props.find(p => p.urn.label === 'IUPAC Name')?.value?.sval;
        const molecularFormula = props.find(p => p.urn.label === 'Molecular Formula')?.value?.sval;

        return {
          cid: String(cid),
          smiles,
          iupac_name: iupacName,
          molecular_formula: molecularFormula
        };
      } catch (error) {
        if (error.response && error.response.status === 404) {
          throw new Error(`CID ${cid} not found in PubChem`);
        }
        throw error;
      }
    });

    return Promise.allSettled(promises);
  } catch (error) {
    console.error('Error fetching compound data:', error);
    throw error;
  }
}

// Utility: Concurrent task limiter
const limitConcurrency = async (tasks, maxConcurrency) => {
  const results = [];
  const executing = new Set();

  for (const task of tasks) {
    const p = Promise.resolve().then(() => task());
    results.push(p);

    if (maxConcurrency <= tasks.length) {
      executing.add(p);
      p.finally(() => executing.delete(p));

      if (executing.size >= maxConcurrency) {
        await Promise.race(executing);
      }
    }
  }

  return Promise.allSettled(results);
};

// Export as a factory function
module.exports = () => {
  const router = express.Router();

  // --- PUBLIC TEST ENDPOINTS FIRST ---
  router.get('/test-python', (req, res) => {
    try {
      const { spawn } = require('child_process');
      const pythonPath = process.env.PYTHON_PATH || 'python';
      console.log('Using Python path:', pythonPath);
      
      const pythonProcess = spawn(pythonPath, ['-c', `
import sys
import os
print("Python Version:", sys.version)
print("Python Executable:", sys.executable)
print("Python Path:", os.environ.get('PATH', ''))
print("Current Working Directory:", os.getcwd())
      `]);
      
      let output = '';
      pythonProcess.stdout.on('data', (data) => {
        output += data.toString();
      });
      
      pythonProcess.stderr.on('data', (data) => {
        output += data.toString();
      });
      
      pythonProcess.on('close', (code) => {
        res.json({ 
          pythonAvailable: code === 0,
          output: output.trim(),
          code,
          path: pythonPath
        });
      });
    } catch (error) {
      res.status(500).json({ 
        pythonAvailable: false, 
        error: error.message,
        path: process.env.PYTHON_PATH || 'python'
      });
    }
  });

  router.get('/test-rdkit', (req, res) => {
    try {
      const { spawn } = require('child_process');
      const pythonPath = process.env.PYTHON_PATH || 'python';
      const pythonProcess = spawn(pythonPath, [
        path.join(__dirname, '../python/ligand_processor.py'),
        '--test-rdkit'
      ]);
      
      let output = '';
      pythonProcess.stdout.on('data', (data) => {
        output += data.toString();
      });
      
      pythonProcess.stderr.on('data', (data) => {
        output += data.toString();
      });
      
      pythonProcess.on('close', (code) => {
        res.json({ 
          rdkitAvailable: code === 0,
          output: output.trim(),
          code 
        });
      });
    } catch (error) {
      res.status(500).json({ 
        rdkitAvailable: false, 
        error: error.message 
      });
    }
  });

  router.get('/test-openbabel', (req, res) => {
    try {
      const { spawn } = require('child_process');
      const pythonPath = process.env.PYTHON_PATH || 'python';
      const pythonProcess = spawn(pythonPath, ['-c', `
from openbabel import openbabel
print("OpenBabel version:", openbabel.OBReleaseVersion())
      `]);
      
      let output = '';
      pythonProcess.stdout.on('data', (data) => {
        output += data.toString();
      });
      
      pythonProcess.stderr.on('data', (data) => {
        output += data.toString();
      });
      
      pythonProcess.on('close', (code) => {
        res.json({ 
          openbabelAvailable: code === 0,
          output: output.trim(),
          code 
        });
      });
    } catch (error) {
      res.status(500).json({ 
        openbabelAvailable: false, 
        error: error.message 
      });
    }
  });

  // --- PROTECTED ROUTES BELOW ---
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
      preparation_settings = {},
    } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Ligand name is required' });
    }

    try {
      const ligandId = uuidv4();

      await pool.execute(
        `INSERT INTO ligands (
          id, name, pubchem_id, smiles_string, structure_file_path, structure_file_url,
          molecular_weight, logp, hbd, hba, rotatable_bonds, tpsa, lipinski_compliant,
          preparation_status, preparation_settings, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [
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
          req.user.id,
        ]
      );

      const [ligands] = await pool.execute('SELECT * FROM ligands WHERE id = ?', [ligandId]);
      res.status(201).json(ligands[0]);
    } catch (error) {
      console.error('Create ligand error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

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
      preparation_settings = {},
    } = req.body;

    try {
      const [result] = await pool.execute(
        `UPDATE ligands SET 
          name = ?, pubchem_id = ?, smiles_string = ?, structure_file_path = ?, 
          structure_file_url = ?, molecular_weight = ?, logp = ?, hbd = ?, 
          hba = ?, rotatable_bonds = ?, tpsa = ?, lipinski_compliant = ?, 
          preparation_status = ?, preparation_settings = ?, updated_at = NOW()
        WHERE id = ? AND created_by = ?`,
        [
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
          req.params.id,
          req.user.id,
        ]
      );

      if (result.affectedRows === 0) {
        return res.status(404).json({ error: 'Ligand not found' });
      }

      const [ligands] = await pool.execute('SELECT * FROM ligands WHERE id = ?', [req.params.id]);
      res.json(ligands[0]);
    } catch (error) {
      console.error('Update ligand error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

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

  router.post('/fetch-pubchem', authenticateToken, async (req, res) => {
    const { cid, name } = req.body;

    if (!cid || !/^\d+$/.test(cid)) {
      return res.status(400).json({ error: 'Valid PubChem CID is required' });
    }

    try {
      const compoundDataArray = await fetchCompoundData([cid]);
      if (!compoundDataArray || !Array.isArray(compoundDataArray) || compoundDataArray.length === 0) {
        return res.status(500).json({ error: `No data returned for CID ${cid} from PubChem` });
      }

      const compoundData = compoundDataArray[0];
      if (compoundData.status === 'rejected') {
        if (compoundData.reason.message.includes('not found in PubChem')) {
          return res.status(404).json({ error: `CID ${cid} not found in PubChem` });
        }
        throw compoundData.reason;
      }

      let actualCompoundData = compoundData.value;
      if (actualCompoundData.status === 'fulfilled' && actualCompoundData.value) {
        actualCompoundData = actualCompoundData.value;
      }

      if (!actualCompoundData) {
        return res.status(400).json({ error: `No data returned for CID ${cid} from PubChem` });
      }

      const { cid: pubchemCid, smiles } = actualCompoundData;
      if (!pubchemCid || !smiles) {
        return res.status(400).json({
          error: `Missing ${!pubchemCid ? 'CID' : ''}${!pubchemCid && !smiles ? ' and ' : ''}${!smiles ? 'SMILES' : ''} for CID ${cid} from PubChem`,
        });
      }

      const ligand = {
        id: uuidv4(),
        name: name || actualCompoundData.iupac_name || `PubChem CID ${cid}`,
        pubchem_id: String(pubchemCid),
        smiles_string: smiles,
        created_by: req.user.id,
      };

      // Calculate properties using Python worker
      const workerPath = path.join(__dirname, '../workers/pythonLigandWorker.js');
      const result = await new Promise((resolve, reject) => {
        const worker = new Worker(workerPath, {
          workerData: {
            ligand,
            preparation_settings: { calculate_properties_only: true }
          }
        });

        worker.on('message', resolve);
        worker.on('error', reject);
        setTimeout(() => {
          worker.terminate();
          reject(new Error('Property calculation timeout'));
        }, 30000);
      });

      if (result.status !== 'success') {
        throw new Error(result.error || `Failed to calculate properties for CID ${cid}`);
      }

      const properties = result.properties;
      const ligandData = {
        id: ligand.id,
        name: name || actualCompoundData.iupac_name || `PubChem CID ${cid}`,
        pubchem_id: String(pubchemCid),
        smiles_string: smiles,
        molecular_formula: actualCompoundData.molecular_formula || 'N/A',
        molecular_weight: properties.molecular_weight,
        logp: properties.logP,
        hbd: properties.hbd,
        hba: properties.hba,
        rotatable_bonds: properties.rotatable_bonds,
        tpsa: properties.tpsa,
        lipinski_compliant: properties.lipinski_compliant,
        preparation_status: 'completed',
        preparation_settings: { calculate_properties_only: true },
        created_by: req.user.id,
        created_at: new Date(),
        updated_at: new Date()
      };

      // Insert the ligand into the database
      await pool.execute(
        `INSERT INTO ligands (
          id, name, pubchem_id, smiles_string, molecular_formula,
          molecular_weight, logp, hbd, hba, rotatable_bonds, tpsa,
          lipinski_compliant, preparation_status, preparation_settings,
          created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          ligandData.id,
          ligandData.name,
          ligandData.pubchem_id,
          ligandData.smiles_string,
          ligandData.molecular_formula,
          ligandData.molecular_weight,
          ligandData.logp,
          ligandData.hbd,
          ligandData.hba,
          ligandData.rotatable_bonds,
          ligandData.tpsa,
          ligandData.lipinski_compliant,
          ligandData.preparation_status,
          JSON.stringify(ligandData.preparation_settings),
          ligandData.created_by,
          ligandData.created_at,
          ligandData.updated_at
        ]
      );

      res.status(201).json(ligandData);
    } catch (error) {
      console.error('Fetch PubChem ligand error for CID', cid, ':', error.message, error.stack);
      res.status(500).json({ error: error.message || 'Failed to fetch from PubChem' });
    }
  });

  router.post('/process', authenticateToken, async (req, res) => {
    const { ligand_ids, filters, preparation_settings } = req.body;
    const io = req.app.get('io');

    if (!ligand_ids || !Array.isArray(ligand_ids)) {
      return res.status(400).json({ error: 'Ligand IDs array is required' });
    }

    try {
      const validFormats = ['PDBQT', 'SDF', 'MOL2'];
      if (preparation_settings && !validFormats.includes(preparation_settings.output_format)) {
        return res.status(400).json({ error: 'Invalid output format' });
      }

      // Fetch ligands
      const [ligands] = await pool.execute(
        `SELECT * FROM ligands WHERE id IN (${ligand_ids.map(() => '?').join(',')}) AND created_by = ?`,
        [...ligand_ids, req.user.id]
      );

      const results = [];
      const errors = [];

      const tasks = ligands.map(ligand => async () => {
        try {
          // Update status to processing
          await pool.execute(
            'UPDATE ligands SET preparation_status = ?, preparation_settings = ? WHERE id = ? AND created_by = ?',
            ['processing', JSON.stringify(preparation_settings || {}), ligand.id, req.user.id]
          );

          io.to(req.user.id).emit('ligandStatusUpdate', {
            ligand_id: ligand.id,
            status: 'processing',
          });

          // Use Python worker for ligand preparation and property calculation
          const workerPath = path.join(__dirname, '../workers/pythonLigandWorker.js');
          const result = await new Promise((resolve, reject) => {
            const worker = new Worker(workerPath, {
              workerData: {
                ligand,
                preparation_settings: preparation_settings || {}
              }
            });

            worker.on('message', resolve);
            worker.on('error', reject);
            setTimeout(() => {
              worker.terminate();
              reject(new Error('Preparation timeout'));
            }, 300000);
          });

          if (result.status === 'success') {
            const { outputFile, properties } = result;
            const lipinskiCompliant = properties.lipinski_compliant ?? ligand.lipinski_compliant;

            await pool.execute(
              `UPDATE ligands SET 
                preparation_status = ?, 
                structure_file_path = ?, 
                molecular_weight = ?, 
                logp = ?, 
                hbd = ?, 
                hba = ?, 
                rotatable_bonds = ?, 
                tpsa = ?, 
                lipinski_compliant = ?, 
                updated_at = NOW()
              WHERE id = ? AND created_by = ?`,
              [
                'completed',
                outputFile,
                properties.molecular_weight,
                properties.logP,
                properties.hbd,
                properties.hba,
                properties.rotatable_bonds,
                properties.tpsa,
                lipinskiCompliant,
                ligand.id,
                req.user.id
              ]
            );

            io.to(req.user.id).emit('ligandStatusUpdate', {
              ligand_id: ligand.id,
              status: 'completed',
            });

            return {
              status: 'fulfilled',
              value: {
                ligand_id: ligand.id,
                message: 'Ligand prepared and properties calculated successfully',
                properties
              }
            };
          } else {
            // Handle partial success
            if (result.properties && Object.values(result.properties).some(val => val !== null)) {
              await pool.execute(
                `UPDATE ligands SET 
                  preparation_status = ?, 
                  molecular_weight = ?, 
                  logp = ?, 
                  hbd = ?, 
                  hba = ?, 
                  rotatable_bonds = ?, 
                  tpsa = ?, 
                  updated_at = NOW()
                WHERE id = ? AND created_by = ?`,
                [
                  'failed',
                  result.properties.molecular_weight,
                  result.properties.logP,
                  result.properties.hbd,
                  result.properties.hba,
                  result.properties.rotatable_bonds,
                  result.properties.tpsa,
                  ligand.id,
                  req.user.id
                ]
              );
            } else {
              await pool.execute(
                'UPDATE ligands SET preparation_status = ? WHERE id = ? AND created_by = ?',
                ['failed', ligand.id, req.user.id]
              );
            }

            io.to(req.user.id).emit('ligandStatusUpdate', {
              ligand_id: ligand.id,
              status: 'failed',
            });

            return {
              status: 'rejected',
              reason: {
                ligand_id: ligand.id,
                error: result.error || 'Ligand preparation failed'
              }
            };
          }
        } catch (error) {
          console.error('Error processing ligand:', error);
          await pool.execute(
            'UPDATE ligands SET preparation_status = ? WHERE id = ? AND created_by = ?',
            ['failed', ligand.id, req.user.id]
          );
          io.to(req.user.id).emit('ligandStatusUpdate', {
            ligand_id: ligand.id,
            status: 'failed',
          });
          return { status: 'rejected', reason: { ligand_id: ligand.id, error: error.message } };
        }
      });

      const processResults = await limitConcurrency(tasks, 3);

      processResults.forEach(result => {
        if (result.status === 'fulfilled') {
          results.push(result.value);
        } else {
          errors.push(result.reason);
        }
      });

      res.json({ results, errors });
    } catch (error) {
      console.error('Process ligands error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // New endpoint for CSV/Excel upload with SMILES processing
  router.post('/upload-smiles', authenticateToken, upload.single('file'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
      }

      const filePath = req.file.path;
      const fileExtension = path.extname(req.file.originalname).toLowerCase();
      
      let data = [];
      
      if (fileExtension === '.csv') {
        // Parse CSV
        const fileContent = await fs.readFile(filePath, 'utf8');
        const lines = fileContent.split('\n');
        
        for (let i = 1; i < lines.length; i++) { // Skip header
          const line = lines[i].trim();
          if (line) {
            const [name, smiles] = line.split(',');
            if (name && smiles) {
              data.push({ name: name.trim(), smiles: smiles.trim() });
            }
          }
        }
      } else if (['.xlsx', '.xls'].includes(fileExtension)) {
        // Parse Excel
        const workbook = xlsx.readFile(filePath);
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = xlsx.utils.sheet_to_json(worksheet);
        
        data = jsonData.map(row => ({
          name: row.name || row.Name || '',
          smiles: row.smiles || row.SMILES || row.Smiles || ''
        })).filter(item => item.name && item.smiles);
      }

      // Clean up uploaded file
      await fs.unlink(filePath);

      if (data.length === 0) {
        return res.status(400).json({ error: 'No valid SMILES data found in file' });
      }

      // Process each SMILES entry
      const results = [];
      const errors = [];

      for (const item of data) {
        try {
          const ligandId = uuidv4();
          const ligand = {
            id: ligandId,
            name: item.name,
            smiles_string: item.smiles,
            created_by: req.user.id,
          };

          // Calculate properties using Python worker
          const workerPath = path.join(__dirname, '../workers/pythonLigandWorker.js');
          const result = await new Promise((resolve, reject) => {
            const worker = new Worker(workerPath, {
              workerData: {
                ligand,
                preparation_settings: { calculate_properties_only: true }
              }
            });

            worker.on('message', resolve);
            worker.on('error', reject);
            setTimeout(() => {
              worker.terminate();
              reject(new Error('Property calculation timeout'));
            }, 30000);
          });

          if (result.status === 'success') {
            const properties = result.properties;
            const ligandData = {
              id: ligand.id,
              name: item.name,
              pubchem_id: null,
              smiles_string: item.smiles,
              molecular_formula: 'N/A',
              molecular_weight: properties.molecular_weight,
              logp: properties.logP,
              hbd: properties.hbd,
              hba: properties.hba,
              rotatable_bonds: properties.rotatable_bonds,
              tpsa: properties.tpsa,
              lipinski_compliant: properties.lipinski_compliant,
              preparation_status: 'pending',
              preparation_settings: { calculate_properties_only: true },
              created_by: req.user.id,
              created_at: new Date(),
              updated_at: new Date()
            };

            // Insert the ligand into the database
            await pool.execute(
              `INSERT INTO ligands (
                id, name, pubchem_id, smiles_string, molecular_formula,
                molecular_weight, logp, hbd, hba, rotatable_bonds, tpsa,
                lipinski_compliant, preparation_status, preparation_settings,
                created_by, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                ligandData.id,
                ligandData.name,
                ligandData.pubchem_id,
                ligandData.smiles_string,
                ligandData.molecular_formula,
                ligandData.molecular_weight,
                ligandData.logp,
                ligandData.hbd,
                ligandData.hba,
                ligandData.rotatable_bonds,
                ligandData.tpsa,
                ligandData.lipinski_compliant,
                ligandData.preparation_status,
                JSON.stringify(ligandData.preparation_settings),
                ligandData.created_by,
                ligandData.created_at,
                ligandData.updated_at
              ]
            );

            results.push(ligandData);
          } else {
            errors.push({ name: item.name, error: result.error || 'Property calculation failed' });
          }
        } catch (error) {
          errors.push({ name: item.name, error: error.message });
        }
      }

      res.json({
        message: `Processed ${results.length} ligands successfully`,
        results,
        errors
      });

    } catch (error) {
      console.error('Upload SMILES error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return router;
};
