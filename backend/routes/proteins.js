const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs').promises;
const { Worker } = require('worker_threads');
const { pool } = require('../config/database');
const authenticateToken = require('../middleware/auth');

module.exports = (io) => {
  // Helper function to fetch PDB file from RCSB PDB
  const fetchPdbFile = async (pdbId) => {
    const url = `https://files.rcsb.org/download/${pdbId}.pdb`;
    console.log(`Fetching PDB file from ${url}`);
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch PDB file for ${pdbId}: ${response.statusText}`);
    }
    return await response.text();
  };

  // Helper function to fetch PDB metadata from RCSB PDB API
  const fetchPdbMetadata = async (pdbId) => {
    const url = `https://data.rcsb.org/rest/v1/core/entry/${pdbId}`;
    console.log(`Fetching metadata for PDB ${pdbId}`);
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to fetch metadata for ${pdbId}: ${response.statusText}`);
      }
      const data = await response.json();
      const chains = data.polymer_entities?.flatMap(entity => 
        entity.rcsb_polymer_entity?.pdbx_strand_id?.split(',') || []
      ).join(', ') || 'N/A';
      return {
        resolution: data.rcsb_entry_info?.resolution_combined?.[0] || null,
        method: data.exptl?.[0]?.method || null,
        chains: chains,
        residues: data.rcsb_entry_info?.polymer_entity_count || null,
      };
    } catch (error) {
      console.warn(`Failed to fetch metadata for ${pdbId}: ${error.message}`);
      return { resolution: null, method: null, chains: 'N/A', residues: null };
    }
  };

  // Helper function to run Open Babel preparation in a worker thread
  const runObabelPreparation = async (proteinId, inputFile, preparationSettings, userId, selectedChains) => {
    console.log(`Starting Open Babel preparation for protein ${proteinId}`);
    const outputFile = path.join(__dirname, '../prepared', `${proteinId}.pdbqt`);
    
    await fs.mkdir(path.dirname(outputFile), { recursive: true });

    return new Promise((resolve, reject) => {
      io.to(userId).emit('preparation-update', { proteinId, status: 'processing', timestamp: new Date().toISOString() });
      try {
        const worker = new Worker(path.join(__dirname, '../workers/obabelWorker.js'), {
          workerData: { inputFile, outputFile, preparationSettings, selectedChains },
        });

        worker.on('message', async (result) => {
          if (result.status === 'success') {
            console.log(`Preparation completed for ${proteinId}: ${result.outputFile}`);
            if (result.warnings) {
              console.warn(`Open Babel warnings for ${proteinId}: ${result.warnings}`);
            }
            // Store preparation status updates in the database
            await pool.execute(
              'UPDATE proteins SET preparation_status_details = ? WHERE id = ?',
              [JSON.stringify(result.statusUpdates), proteinId]
            );
            io.to(userId).emit('preparation-update', {
              proteinId,
              status: 'completed',
              outputFile: result.outputFile,
              preparationStatus: result.statusUpdates,
              timestamp: new Date().toISOString()
            });
            resolve(result.outputFile);
          } else {
            console.error(`Preparation failed for ${proteinId}: ${result.error}`);
            io.to(userId).emit('preparation-update', {
              proteinId,
              status: 'failed',
              error: result.error,
              preparationStatus: result.statusUpdates,
              timestamp: new Date().toISOString()
            });
            reject(new Error(result.error));
          }
        });

        worker.on('error', (err) => {
          console.error(`Worker error for ${proteinId}: ${err.message}`);
          io.to(userId).emit('preparation-update', {
            proteinId,
            status: 'failed',
            error: err.message,
            timestamp: new Date().toISOString()
          });
          reject(err);
        });

        worker.on('exit', (code) => {
          if (code !== 0) {
            const errMsg = `Worker stopped with exit code ${code}`;
            console.error(errMsg);
            io.to(userId).emit('preparation-update', {
              proteinId,
              status: 'failed',
              error: errMsg,
              timestamp: new Date().toISOString()
            });
            reject(new Error(errMsg));
          }
        });
      } catch (err) {
        console.error(`Failed to start worker for ${proteinId}: ${err.message}`);
        io.to(userId).emit('preparation-update', {
          proteinId,
          status: 'failed',
          error: err.message,
          timestamp: new Date().toISOString()
        });
        reject(err);
      }
    });
  };

  // GET /api/proteins - Fetch all proteins for the authenticated user
  router.get('/', authenticateToken, async (req, res) => {
    try {
      console.log(`Fetching proteins for user ${req.user.id}`);
      const [proteins] = await pool.execute(
        'SELECT * FROM proteins WHERE created_by = ?',
        [req.user.id]
      );
      res.json(proteins);
    } catch (error) {
      console.error(`Error fetching proteins for user ${req.user.id}:`, error.message);
      res.status(500).json({ error: 'Failed to fetch proteins', details: error.message });
    }
  });

  // POST /api/proteins - Create multiple protein entries
  router.post('/', authenticateToken, async (req, res) => {
    const { proteins } = req.body;

    if (!Array.isArray(proteins) || proteins.length === 0) {
      return res.status(400).json({ error: 'An array of proteins with name, PDB ID, and preparation settings is required' });
    }

    const tempDir = path.join(__dirname, '../temp');
    await fs.mkdir(tempDir, { recursive: true });

    const results = [];
    const errors = [];

    for (const proteinData of proteins) {
      const { name, pdb_id, description, preparation_settings, selected_chains } = proteinData;

      if (!name || !pdb_id || !preparation_settings) {
        errors.push({ pdb_id, error: 'Name, PDB ID, and preparation settings are required' });
        continue;
      }

      const proteinId = uuidv4();
      const tempFilePath = path.join(tempDir, `${proteinId}.pdb`);

      try {
        console.log(`Downloading PDB ${pdb_id} for ${proteinId}`);
        const pdbContent = await fetchPdbFile(pdb_id);
        await fs.writeFile(tempFilePath, pdbContent);
        console.log(`Downloaded PDB ${pdb_id} to ${tempFilePath}`);

        const metadata = await fetchPdbMetadata(pdb_id);

        const preparation_status = 'pending';
        await pool.execute(
          `INSERT INTO proteins (
            id, name, pdb_id, description, structure_file_path, structure_file_url,
            preparation_status, preparation_settings, resolution, method, chains, residues,
            selected_chains, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
          [
            proteinId,
            name,
            pdb_id,
            description,
            tempFilePath,
            null,
            preparation_status,
            JSON.stringify(preparation_settings),
            metadata.resolution,
            metadata.method,
            metadata.chains,
            metadata.residues,
            selected_chains ? JSON.stringify(selected_chains) : null,
            req.user.id,
          ]
        );

        console.log(`Protein ${proteinId} created successfully`);
        io.to(req.user.id).emit('preparation-update', {
          proteinId,
          status: 'created',
          timestamp: new Date().toISOString()
        });

        results.push({ id: proteinId, pdb_id, message: 'Protein created successfully' });
      } catch (error) {
        console.error(`Error creating protein ${proteinId} (PDB: ${pdb_id}):`, error.message);
        await fs.unlink(tempFilePath).catch(err => console.warn(`Failed to delete temp file ${tempFilePath}: ${err.message}`));
        errors.push({ pdb_id, error: error.message });
      }
    }

    res.status(207).json({ results, errors });
  });

  // POST /api/proteins/prepare - Prepare multiple proteins
  router.post('/prepare', authenticateToken, async (req, res) => {
    const { protein_ids, preparation_settings } = req.body;

    if (!Array.isArray(protein_ids) || protein_ids.length === 0 || !preparation_settings || typeof preparation_settings !== 'object') {
      return res.status(400).json({ error: 'Array of protein IDs and preparation settings are required' });
    }

    const validSettings = [
      'remove_water',
      'add_hydrogens',
      'assign_charges',
      'remove_heteroatoms',
      'optimize_side_chains',
      'ph',
      'output_format'
    ];
    const settingsKeys = Object.keys(preparation_settings);
    const invalidSettings = settingsKeys.filter(key => !validSettings.includes(key));
    if (invalidSettings.length > 0) {
      return res.status(400).json({ error: `Invalid preparation settings: ${invalidSettings.join(', ')}` });
    }

    const results = [];
    const errors = [];

    for (const id of protein_ids) {
      try {
        console.log(`Preparing protein ${id} for user ${req.user.id}`);
        const [proteins] = await pool.execute(
          'SELECT * FROM proteins WHERE id = ? AND created_by = ?',
          [id, req.user.id]
        );

        if (proteins.length === 0) {
          errors.push({ protein_id: id, error: 'Protein not found' });
          continue;
        }

        const protein = proteins[0];
        if (protein.preparation_status === 'processing') {
          errors.push({ protein_id: id, error: 'Protein preparation already in progress' });
          continue;
        }
        if (protein.preparation_status === 'completed') {
          errors.push({ protein_id: id, error: 'Protein already prepared' });
          continue;
        }

        const inputFile = protein.structure_file_path;
        if (!inputFile || !(await fs.stat(inputFile).catch(() => false))) {
          errors.push({ protein_id: id, error: 'Input file not found' });
          continue;
        }

        console.log(`Updating status to processing for ${id}`);
        await pool.execute(
          'UPDATE proteins SET preparation_status = ?, updated_at = NOW() WHERE id = ?',
          ['processing', id]
        );

        const selectedChains = protein.selected_chains ? JSON.parse(protein.selected_chains) : null;
        const outputPath = await runObabelPreparation(id, inputFile, preparation_settings, req.user.id, selectedChains);

        console.log(`Updating database with output: ${outputPath}`);
        await pool.execute(
          'UPDATE proteins SET structure_file_path = ?, preparation_status = ?, updated_at = NOW() WHERE id = ?',
          [outputPath, 'completed', id]
        );

        results.push({ protein_id: id, message: 'Protein preparation started' });
      } catch (error) {
        console.error(`Prepare protein ${id} error:`, error.message);
        try {
          await pool.execute(
            'UPDATE proteins SET preparation_status = ?, updated_at = NOW() WHERE id = ?',
            ['failed', id]
          );
        } catch (dbError) {
          console.error(`Failed to update status to failed for ${id}: ${dbError.message}`);
        }
        io.to(req.user.id).emit('preparation-update', {
          proteinId: id,
          status: 'failed',
          error: error.message,
          timestamp: new Date().toISOString()
        });
        errors.push({ protein_id: id, error: error.message });
      }
    }

    res.status(207).json({ results, errors });
  });

  // DELETE /api/proteins/:id - Delete a protein
  router.delete('/:id', authenticateToken, async (req, res) => {
    const { id } = req.params;

    try {
      const [proteins] = await pool.execute(
        'SELECT structure_file_path FROM proteins WHERE id = ? AND created_by = ?',
        [id, req.user.id]
      );

      if (proteins.length === 0) {
        return res.status(404).json({ error: 'Protein not found' });
      }

      const protein = proteins[0];
      if (protein.structure_file_path) {
        await fs.unlink(protein.structure_file_path).catch(err => console.warn(`Failed to delete file ${protein.structure_file_path}: ${err.message}`));
      }

      await pool.execute('DELETE FROM proteins WHERE id = ?', [id]);
      console.log(`Protein ${id} deleted successfully`);
      res.json({ message: 'Protein deleted successfully' });
    } catch (error) {
      console.error(`Error deleting protein ${id}:`, error.message);
      res.status(500).json({ error: 'Failed to delete protein', details: error.message });
    }
  });

  // GET /api/proteins/:id/download - Download a prepared protein file
  router.get('/:id/download', authenticateToken, async (req, res) => {
    const { id } = req.params;

    try {
      const [proteins] = await pool.execute(
        'SELECT * FROM proteins WHERE id = ? AND created_by = ?',
        [id, req.user.id]
      );
      if (proteins.length === 0) {
        return res.status(404).json({ error: 'Protein not found' });
      }

      const protein = proteins[0];
      if (protein.preparation_status !== 'completed') {
        return res.status(400).json({ error: 'Protein preparation not completed' });
      }

      if (!protein.structure_file_path) {
        return res.status(400).json({ error: 'No prepared file available for this protein' });
      }

      const filePath = protein.structure_file_path;
      const fileName = `${protein.name.replace(/\s+/g, '_')}.pdbqt`;

      if (!(await fs.stat(filePath).catch(() => false))) {
        return res.status(404).json({ error: 'Prepared file not found on server' });
      }

      res.download(filePath, fileName, (err) => {
        if (err) {
          console.error(`Error sending file ${filePath}:`, err.message);
          res.status(500).json({ error: 'Failed to download file', details: err.message });
        }
      });
    } catch (error) {
      console.error(`Download protein ${id} error:`, error.message);
      res.status(500).json({ error: 'Failed to download protein', details: error.message });
    }
  });

  // GET /api/proteins/:id - Fetch details of a specific protein
  router.get('/:id', authenticateToken, async (req, res) => {
    const { id } = req.params;

    try {
      const [proteins] = await pool.execute(
        'SELECT * FROM proteins WHERE id = ? AND created_by = ?',
        [id, req.user.id]
      );

      if (proteins.length === 0) {
        return res.status(404).json({ error: 'Protein not found' });
      }

      res.json(proteins[0]);
    } catch (error) {
      console.error(`Error fetching protein ${id}:`, error.message);
      res.status(500).json({ error: 'Failed to fetch protein details', details: error.message });
    }
  });

  return router;
};