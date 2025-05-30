const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { pool } = require('../config/database');
const authenticateToken = require('../middleware/auth');
const path = require('path');
const fs = require('fs').promises;
const axios = require('axios');
const { Worker } = require('worker_threads');

const router = express.Router();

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
module.exports = (rdkit) => {
  // Utility: Delay function for rate limiting
  const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

  // Fetch compound data from PubChem for multiple CIDs
  const fetchCompoundData = async (cids, maxRetries = 3, baseDelay = 1000, maxMW = 1000) => {
    const baseUrl = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';
    const tasks = cids.map(cid => async () => {
      for (let attempt = 0; attempt < maxRetries; attempt++) {
        try {
          const response = await axios.get(
            `${baseUrl}/compound/cid/${cid}/property/MolecularFormula,IUPACName,MolecularWeight,CanonicalSMILES,IsomericSMILES/JSON`,
            {
              timeout: 10000,
              headers: {
                'User-Agent': 'MolDockPro/1.0 (contact@example.com)',
              },
            }
          );

          if (!response.data?.PropertyTable?.Properties?.length) {
            throw new Error(`No properties found for CID ${cid}`);
          }

          const property = response.data.PropertyTable.Properties[0];
          const smiles = property.CanonicalSMILES || property.IsomericSMILES || '';

          if (!property.MolecularWeight) {
            throw new Error(`Molecular weight missing for CID ${cid}`);
          }
          if (property.MolecularWeight > maxMW) {
            throw new Error(
              `Molecular weight ${property.MolecularWeight} exceeds maximum limit of ${maxMW}`
            );
          }

          const compoundData = {
            cid: String(property.CID),
            iupac_name: property.IUPACName || 'N/A',
            molecular_formula: property.MolecularFormula || 'N/A',
            smiles: smiles,
            fetched_at: new Date().toISOString(),
          };

          await delay(baseDelay);
          return { status: 'fulfilled', value: compoundData };
        } catch (error) {
          if (error.response) {
            if (error.response.status === 503) {
              await delay(baseDelay * 4);
              continue;
            }
            if (error.response.status === 404) {
              return { status: 'rejected', reason: new Error(`CID ${cid} not found in PubChem`) };
            }
            if (error.response.status === 429) {
              await delay(baseDelay * 6);
              continue;
            }
          }
          console.error(`Error fetching CID ${cid}:`, error.message);
          return { status: 'rejected', reason: error };
        }
      }
      return { status: 'rejected', reason: new Error(`Failed to fetch data for CID ${cid} after ${maxRetries} attempts`) };
    });

    return limitConcurrency(tasks, 5);
  };

  // Validate SMILES using RDKit
  const validateSmiles = (smiles) => {
    try {
      const mol = rdkit.get_mol(smiles);
      const isValid = mol.is_valid();
      mol.delete();
      return isValid;
    } catch (error) {
      console.error('SMILES validation error:', error.message);
      return false;
    }
  };

  // Calculate properties using RDKit
  const calculatePropertiesWithRDKit = (smiles) => {
    try {
      const mol = rdkit.get_mol(smiles);
      if (!mol.is_valid()) {
        throw new Error('Invalid SMILES string');
      }

      const properties = {
        molecular_weight: parseFloat(mol.get_mol_weight()) || null,
        logP: parseFloat(mol.get_logp()) || null,
        hbd: parseInt(mol.get_num_hbd()) || null,
        hba: parseInt(mol.get_num_hba()) || null,
        rotatable_bonds: parseInt(mol.get_num_rotatable_bonds()) || null,
        tpsa: parseFloat(mol.get_tpsa()) || null
      };

      mol.delete();
      return properties;
    } catch (error) {
      console.error('RDKit property calculation error:', error.message);
      throw error;
    }
  };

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

  // Download ligand file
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

  // Fetch ligand from PubChem by CID (GET)
  router.get('/fetchPubChem/:cid', authenticateToken, async (req, res) => {
    const { cid } = req.params;
    const name = req.headers['x-ligand-name'];

    if (!cid || !/^\d+$/.test(cid)) {
      return res.status(400).json({ error: 'Valid PubChem CID is required' });
    }

    try {
      const [compoundData] = await fetchCompoundData([cid]);
      if (compoundData.status === 'rejected') {
        throw compoundData.reason;
      }

      const smiles = compoundData.value.smiles;
      if (!validateSmiles(smiles)) {
        throw new Error(`Invalid SMILES string from PubChem for CID ${cid}`);
      }

      const ligand = {
        id: uuidv4(),
        name: name || compoundData.value.iupac_name,
        pubchem_id: compoundData.value.cid.toString(),
        smiles_string: smiles,
        created_by: req.user.id,
      };

      // Calculate properties using RDKit via the worker
      const workerPath = path.join(__dirname, '../workers/ligandPreparationWorker.js');
      const result = await new Promise((resolve, reject) => {
        const worker = new Worker(workerPath, {
          workerData: {
            ligand,
            preparation_settings: { calculate_properties_only: true },
            rdkitModule: rdkit // Pass RDKit instance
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
        name: name || compoundData.value.iupac_name,
        pubchem_id: compoundData.value.cid.toString(),
        smiles_string: smiles,
        molecular_formula: compoundData.value.molecular_formula,
        molecular_weight: properties.molecular_weight,
        logp: properties.logP,
        hbd: properties.hbd,
        hba: properties.hba,
        rotatable_bonds: properties.rotatable_bonds,
        tpsa: properties.tpsa,
      };

      res.status(200).json(ligandData);
    } catch (error) {
      console.error('Fetch PubChem ligand error:', error);
      res.status(500).json({ error: error.message || 'Failed to fetch from PubChem' });
    }
  });

  // Fetch ligand from PubChem by POST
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

      if (!validateSmiles(smiles)) {
        return res.status(400).json({ error: `Invalid SMILES string from PubChem for CID ${cid}` });
      }

      const ligand = {
        id: uuidv4(),
        name: name || actualCompoundData.iupac_name || `PubChem CID ${cid}`,
        pubchem_id: String(pubchemCid),
        smiles_string: smiles,
        created_by: req.user.id,
      };

      // Calculate properties using RDKit via the worker
      const workerPath = path.join(__dirname, '../workers/ligandPreparationWorker.js');
      const result = await new Promise((resolve, reject) => {
        const worker = new Worker(workerPath, {
          workerData: {
            ligand,
            preparation_settings: { calculate_properties_only: true },
            rdkitModule: rdkit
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
      };

      res.status(200).json(ligandData);
    } catch (error) {
      console.error('Fetch PubChem ligand error for CID', cid, ':', error.message, error.stack);
      res.status(500).json({ error: error.message || 'Failed to fetch from PubChem' });
    }
  });

  // Process ligands with OpenBabel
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
          // Validate SMILES
          if (!ligand.smiles_string || !validateSmiles(ligand.smiles_string)) {
            throw new Error('Invalid SMILES string for ligand');
          }

          // Update status to processing
          await pool.execute(
            'UPDATE ligands SET preparation_status = ?, preparation_settings = ? WHERE id = ? AND created_by = ?',
            ['processing', JSON.stringify(preparation_settings || {}), ligand.id, req.user.id]
          );

          io.to(req.user.id).emit('ligandStatusUpdate', {
            ligand_id: ligand.id,
            status: 'processing',
          });

          // Use worker for ligand preparation and property calculation
          const workerPath = path.join(__dirname, '../workers/ligandPreparationWorker.js');
          const result = await new Promise((resolve, reject) => {
            const worker = new Worker(workerPath, {
              workerData: {
                ligand,
                preparation_settings: preparation_settings || {},
                rdkitModule: rdkit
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
            const lipinskiCompliant = properties.molecular_weight !== null &&
              properties.logP !== null &&
              properties.hbd !== null &&
              properties.hba !== null
              ? properties.molecular_weight <= 500 &&
                properties.logP <= 5 &&
                properties.hbd <= 5 &&
                properties.hba <= 10
              : ligand.lipinski_compliant;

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

      const processResults = await limitConcurrency(tasks, 5);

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

  router.get('/test-rdkit', (req, res) => {
    try {
      const mol = rdkit.get_mol('c1ccccc1');
      const isValid = mol.is_valid();
      mol.delete();
      res.json({ rdkitInitialized: true, isValid });
    } catch (error) {
      res.status(500).json({ rdkitInitialized: false, error: error.message });
    }
  });

  return router;
};