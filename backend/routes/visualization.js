const express = require('express');
const { spawn } = require('child_process');
const path = require('path');
const router = express.Router();
const auth = require('../middleware/auth');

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
        // Look up output_pdbqt path from docking_results
        const [results] = await req.app.get('db').execute(
            `SELECT output_pdbqt FROM docking_results WHERE id = ?`,
            [combinationId]
        );
        if (!results.length || !results[0].output_pdbqt) {
            return res.status(404).json({ error: 'Docked complex file not found' });
        }
        // Always prefix with backend/
        const dockedPath = ensureBackendPrefix(results[0].output_pdbqt.replace(/\\/g, '/'));
        const streamlitUrl = `http://localhost:8501/?docked=${encodeURIComponent(dockedPath)}`;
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
        const filePath = require('path').join(__dirname, '../docking_results', jobId, fileName);
        if (!require('fs').existsSync(filePath)) {
            return res.status(404).json({ error: 'Combined complex file not found' });
        }
        // Use Open Babel to convert to PDB
        const obabelPath = require('path').join(__dirname, '../docking_tools/obabel.exe');
        const { spawnSync } = require('child_process');
        const result = spawnSync(obabelPath, ['-ipdbqt', filePath, '-opdb', '-xk'], { encoding: 'utf8' });
        if (result.error || result.status !== 0) {
            return res.status(500).json({ error: 'Failed to convert to PDB', details: result.stderr || result.error });
        }
        res.setHeader('Content-Disposition', `attachment; filename="${fileName.replace('.pdbqt', '.pdb')}"`);
        res.setHeader('Content-Type', 'chemical/x-pdb');
        res.send(result.stdout);
    } catch (error) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router; 