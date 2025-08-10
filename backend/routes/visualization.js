const express = require('express');
const { spawn, spawnSync } = require('child_process');
const path = require('path');
const router = express.Router();
const auth = require('../middleware/auth');
const fs = require('fs');

function ensureBackendPrefix(p) {
  if (!p.startsWith('backend/')) return 'backend/' + p.replace(/^\\|^\//, '');
  return p;
}

/**
 * @route POST /api/visualization/ligand/:id
 * @desc Return Streamlit URL for ligand visualization
 * @access Private
 */
router.post('/ligand/:id', auth, async (req, res) => {
    try {
        const { id } = req.params;
        // Look up prepared_pdb_path for this ligand
        const [results] = await req.app.get('db').execute(
            `SELECT prepared_pdb_path FROM ligands WHERE id = ?`,
            [id]
        );
        if (!results.length || !results[0].prepared_pdb_path) {
            return res.status(404).json({ error: 'Ligand file not found' });
        }
        // Always prefix with backend/
        const ligandPath = ensureBackendPrefix(results[0].prepared_pdb_path.replace(/\\/g, '/'));
        const streamlitUrl = `http://localhost:8501/?ligand=${encodeURIComponent(ligandPath)}`;
        res.json({ success: true, url: streamlitUrl });
    } catch (error) {
        console.error('[visualization] Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @route POST /api/visualization/protein/:id
 * @desc Return Streamlit URL for protein visualization
 * @access Private
 */
router.post('/protein/:id', auth, async (req, res) => {
    try {
        const { id } = req.params;
        // Look up prepared_pdb_path for this protein
        const [results] = await req.app.get('db').execute(
            `SELECT prepared_pdb_path FROM proteins WHERE id = ?`,
            [id]
        );
        if (!results.length || !results[0].prepared_pdb_path) {
            return res.status(404).json({ error: 'Protein file not found' });
        }
        // Always prefix with backend/
        const proteinPath = ensureBackendPrefix(results[0].prepared_pdb_path.replace(/\\/g, '/'));
        const streamlitUrl = `http://localhost:8501/?protein=${encodeURIComponent(proteinPath)}`;
        res.json({ success: true, url: streamlitUrl });
    } catch (error) {
        console.error('[visualization] Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @route POST /api/visualization/docked-complex/:combinationId
 * @desc Return Streamlit URL for docked complex visualization
 * @access Private
 */
router.post('/docked-complex/:combinationId', auth, async (req, res) => {
    try {
        const { combinationId } = req.params;
        // Find the job_id and pocket_id for this combination
        const [combRows] = await req.app.get('db').execute(
            `SELECT job_id, pocket_id FROM job_combinations WHERE id = ?`,
            [combinationId]
        );
        if (!combRows.length) {
            return res.status(404).json({ error: 'Combination not found' });
        }
        const jobId = combRows[0].job_id;
        const pocketId = combRows[0].pocket_id;
        // Fetch the output_pdbqt path from docking_results
        const [dockRows] = await req.app.get('db').execute(
            `SELECT output_pdbqt FROM docking_results WHERE id = ?`,
            [combinationId]
        );
        if (!dockRows.length || !dockRows[0].output_pdbqt) {
            return res.status(404).json({ error: 'Docked complex file path not found in database' });
        }
        let combinedPath = dockRows[0].output_pdbqt.replace(/\\/g, '/'); // Normalize slashes
        console.log('[DEBUG] Raw output_pdbqt from DB:', combinedPath);
        // Detect if path is absolute (Windows or Unix)
        const isAbsolute = path.isAbsolute(combinedPath) || /^[A-Za-z]:[\\/]/.test(combinedPath);
        if (!isAbsolute && !combinedPath.startsWith('backend/') && !combinedPath.startsWith('docking_results/')) {
            combinedPath = 'backend/' + combinedPath.replace(/^\/*/, '');
        }

        const absPath = isAbsolute ? combinedPath : path.join(process.cwd(), combinedPath);
        console.log('[DEBUG] Checking for combined file at:', absPath);
        if (!fs.existsSync(absPath)) {
            return res.status(404).json({ error: 'Combined complex file not found' });
        }
        const streamlitUrl = `http://localhost:8501/?docked=${encodeURIComponent(combinedPath.replace(/\\/g, '/'))}`;
        res.json({ success: true, url: streamlitUrl });
    } catch (error) {
        console.error('[visualization] Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * @route GET /api/download/pdb/:combinationId/:pocketId?
 * @desc Download combined complex as PDB (converted from PDBQT)
 * @access Private
 */
router.get('/download/pdb/:combinationId/:pocketId?', auth, async (req, res) => {
    try {
        const { combinationId, pocketId } = req.params;
        // Find the job_id for this combination
        const [combRows] = await req.app.get('db').execute(
            `SELECT job_id FROM job_combinations WHERE id = ?`,
            [combinationId]
        );
        if (!combRows.length) {
            return res.status(404).json({ error: 'Combination not found' });
        }
        const jobId = combRows[0].job_id;
        const fileName = `combined_complex_${combinationId}${pocketId ? `_${pocketId}` : ''}.pdbqt`;
        const filePath = path.join(__dirname, '../docking_results', jobId, fileName);
        if (!fs.existsSync(filePath)) {
            return res.status(404).json({ error: 'Combined complex file not found' });
        }
        
        // --- MODIFICATION START ---
        // Use Open Babel to convert to PDB, reading the path from .env
        const obabelPath = process.env.OBABEL_PATH;
        if (!obabelPath) {
          throw new Error('Server configuration error: OBABEL_PATH is not defined in the .env file.');
        }
        // --- MODIFICATION END ---
        
        const result = spawnSync(obabelPath, ['-ipdbqt', filePath, '-opdb', '-xk'], { encoding: 'utf8' });
        if (result.error || result.status !== 0) {
            return res.status(500).json({ error: 'Failed to convert to PDB', details: result.stderr || result.error });
        }
        res.setHeader('Content-Disposition', `attachment; filename="${fileName.replace('.pdbqt', '.pdb')}"`);
        res.setHeader('Content-Type', 'chemical/x-pdb');
        res.send(result.stdout);
    } catch (error) {
        console.error('[Download PDB Error]:', error);
        res.status(500).json({ error: 'Internal server error', details: error.message });
    }
});

module.exports = router;
