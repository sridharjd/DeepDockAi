const express = require('express');
const { spawn } = require('child_process');
const path = require('path');
const router = express.Router();
const auth = require('../middleware/auth');

/**
 * @route POST /api/visualization/ligand/:id
 * @desc Create 3D visualization for ligand
 * @access Private
 */
router.post('/ligand/:id', auth, async (req, res) => {
    try {
        const { id } = req.params;
        const { output_format = 'html' } = req.body;
        
        console.log(`[visualization] [DEBUG] Requested ligand visualization for id: ${id}`);
        // Validate output format
        const validFormats = ['html', 'png', 'jpg', 'svg'];
        if (!validFormats.includes(output_format)) {
            return res.status(400).json({ 
                error: 'Invalid output format. Supported formats: html, png, jpg, svg' 
            });
        }
        // Run Python visualizer
        const pythonScript = path.join(__dirname, '../python/molecular_visualizer.py');
        const args = ['--type', 'ligand', '--id', id, '--output', output_format];
        console.log(`[visualization] [DEBUG] Python script: ${pythonScript}`);
        console.log(`[visualization] [DEBUG] Python args: ${args.join(' ')}`);
        const pythonProcess = spawn('python', [pythonScript, ...args], {
            cwd: path.join(__dirname, '../python'),
            stdio: ['pipe', 'pipe', 'pipe']
        });
        let stdout = '';
        let stderr = '';
        pythonProcess.stdout.on('data', (data) => {
            stdout += data.toString();
        });
        pythonProcess.stderr.on('data', (data) => {
            stderr += data.toString();
        });
        pythonProcess.on('close', async (code) => {
            console.log(`[visualization] [DEBUG] Python process exited with code: ${code}`);
            console.log(`[visualization] [DEBUG] Python stdout: ${stdout}`);
            console.log(`[visualization] [DEBUG] Python stderr: ${stderr}`);
            if (code !== 0) {
                console.error(`[visualization] Python process failed with code ${code}`);
                console.error(`[visualization] stderr: ${stderr}`);
                return res.status(500).json({ 
                    error: 'Failed to create visualization',
                    details: stderr
                });
            }
            try {
                // Parse the JSON output from Python
                const lines = stdout.split('\n');
                let jsonOutput = null;
                for (const line of lines) {
                    if (line.trim().startsWith('{') && line.trim().endsWith('}')) {
                        try {
                            jsonOutput = JSON.parse(line.trim());
                            break;
                        } catch (e) {
                            // Continue looking for valid JSON
                        }
                    }
                }
                console.log(`[visualization] [DEBUG] Parsed JSON output:`, jsonOutput);
                if (!jsonOutput || !jsonOutput.success) {
                    return res.status(500).json({ 
                        error: 'Failed to generate visualization',
                        details: stdout
                    });
                }
                res.json({
                    success: true,
                    visualization_data: {
                        html_content: jsonOutput.html_content,
                        output_format: output_format,
                        metadata: jsonOutput.metadata,
                        molecule_data: jsonOutput.ligand_data
                    }
                });
            } catch (error) {
                console.error('[visualization] Error processing result:', error);
                res.status(500).json({ 
                    error: 'Failed to process visualization result',
                    details: stdout
                });
            }
        });
        pythonProcess.on('error', (error) => {
            console.error('[visualization] Failed to start Python process:', error);
            res.status(500).json({ 
                error: 'Failed to start visualization process' 
            });
        });
    } catch (error) {
        console.error('[visualization] Error:', error);
        res.status(500).json({ 
            error: 'Internal server error' 
        });
    }
});

/**
 * @route POST /api/visualization/protein/:id
 * @desc Create 3D visualization for protein
 * @access Private
 */
router.post('/protein/:id', auth, async (req, res) => {
    try {
        const { id } = req.params;
        const { output_format = 'html' } = req.body;
        
        console.log(`[visualization] Creating 3D visualization for protein ${id}`);
        
        // Validate output format
        const validFormats = ['html', 'png', 'jpg', 'svg'];
        if (!validFormats.includes(output_format)) {
            return res.status(400).json({ 
                error: 'Invalid output format. Supported formats: html, png, jpg, svg' 
            });
        }
        
        // Run Python visualizer
        const pythonScript = path.join(__dirname, '../python/molecular_visualizer.py');
        const args = ['--type', 'protein', '--id', id, '--output', output_format];
        
        // Pass pocket as env variable if present
        const env = { ...process.env };
        if (req.body.pocket) {
            env.POCKET_JSON = JSON.stringify(req.body.pocket);
        }
        
        const pythonProcess = spawn('python', [pythonScript, ...args], {
            cwd: path.join(__dirname, '../python'),
            stdio: ['pipe', 'pipe', 'pipe'],
            env
        });
        
        let stdout = '';
        let stderr = '';
        
        pythonProcess.stdout.on('data', (data) => {
            stdout += data.toString();
        });
        
        pythonProcess.stderr.on('data', (data) => {
            stderr += data.toString();
        });
        
        pythonProcess.on('close', async (code) => {
            if (code !== 0) {
                console.error(`[visualization] Python process failed with code ${code}`);
                console.error(`[visualization] stderr: ${stderr}`);
                return res.status(500).json({ 
                    error: 'Failed to create visualization',
                    details: stderr
                });
            }
            
            try {
                // Parse the JSON output from Python
                const lines = stdout.split('\n');
                let jsonOutput = null;
                
                for (const line of lines) {
                    if (line.trim().startsWith('{') && line.trim().endsWith('}')) {
                        try {
                            jsonOutput = JSON.parse(line.trim());
                            break;
                        } catch (e) {
                            // Continue looking for valid JSON
                        }
                    }
                }
                
                if (!jsonOutput || !jsonOutput.success) {
                    return res.status(500).json({ 
                        error: 'Failed to generate visualization',
                        details: stdout
                    });
                }
                
                res.json({
                    success: true,
                    visualization_data: {
                        html_content: jsonOutput.html_content,
                        output_format: output_format,
                        metadata: jsonOutput.metadata,
                        molecule_data: jsonOutput.protein_data
                    }
                });
                
            } catch (error) {
                console.error('[visualization] Error processing result:', error);
                res.status(500).json({ 
                    error: 'Failed to process visualization result',
                    details: stdout
                });
            }
        });
        
        pythonProcess.on('error', (error) => {
            console.error('[visualization] Failed to start Python process:', error);
            res.status(500).json({ 
                error: 'Failed to start visualization process' 
            });
        });
        
    } catch (error) {
        console.error('[visualization] Error:', error);
        res.status(500).json({ 
            error: 'Internal server error' 
        });
    }
});

/**
 * @route POST /api/visualization/docked-complex/:combinationId
 * @desc Create 3D visualization for docked complex (protein + ligand)
 * @access Private
 */
router.post('/docked-complex/:combinationId', auth, async (req, res) => {
    try {
        const { combinationId } = req.params;
        const { output_format = 'html' } = req.body;
        // Look up output_pdbqt path from docking_results
        const [results] = await req.app.get('db').execute(
            `SELECT output_pdbqt FROM docking_results WHERE id = ?`,
            [combinationId]
        );
        if (!results.length || !results[0].output_pdbqt) {
            return res.status(404).json({ error: 'Docked complex file not found' });
        }
        const pdbqtPath = results[0].output_pdbqt;
        // Run Python visualizer on the pdbqt file
        const pythonScript = path.join(__dirname, '../python/molecular_visualizer.py');
        const args = ['--type', 'protein', '--id', pdbqtPath, '--output', output_format];
        const pythonProcess = spawn('python', [pythonScript, ...args], {
            cwd: path.join(__dirname, '../python'),
            stdio: ['pipe', 'pipe', 'pipe']
        });
        let stdout = '';
        let stderr = '';
        pythonProcess.stdout.on('data', (data) => { stdout += data.toString(); });
        pythonProcess.stderr.on('data', (data) => { stderr += data.toString(); });
        pythonProcess.on('close', async (code) => {
            if (code !== 0) {
                return res.status(500).json({ error: 'Failed to create visualization', details: stderr });
            }
            try {
                const lines = stdout.split('\n');
                let jsonOutput = null;
                for (const line of lines) {
                    if (line.trim().startsWith('{') && line.trim().endsWith('}')) {
                        try {
                            jsonOutput = JSON.parse(line.trim());
                            break;
                        } catch (e) {}
                    }
                }
                if (!jsonOutput || !jsonOutput.success) {
                    return res.status(500).json({ error: 'Failed to generate visualization', details: stdout });
                }
                res.json({
                    success: true,
                    visualization_data: {
                        html_content: jsonOutput.html_content,
                        output_format: output_format,
                        metadata: jsonOutput.metadata,
                        molecule_data: null
                    }
                });
            } catch (error) {
                res.status(500).json({ error: 'Failed to process visualization result', details: stdout });
            }
        });
        pythonProcess.on('error', (error) => {
            res.status(500).json({ error: 'Failed to start visualization process' });
        });
    } catch (error) {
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