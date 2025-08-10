const { parentPort, workerData } = require('worker_threads');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const { ligand } = workerData;

async function runPythonProcess(pythonExecutable, scriptPath, args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(pythonExecutable, [scriptPath, ...args], {
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 300000,
    });
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (data) => { stdout += data.toString(); });
    proc.stderr.on('data', (data) => { stderr += data.toString(); });
    proc.on('close', (code) => {
      try {
        if (code !== 0) {
          console.error(`[pythonLigandWorker] Python process stderr:\n${stderr}`);
          console.error(`[pythonLigandWorker] Python process stdout:\n${stdout}`);
          throw new Error(`Python process exited with code ${code}: ${stderr}`);
        }
        resolve(stdout);
      } catch (err) {
        reject(err);
      }
    });
    proc.on('error', (err) => reject(err));
  });
}

async function run() {
  try {
    const pythonExecutable = 'python';
    const ligandProcessorScript = path.join(__dirname, '..', 'python', 'ligand_processor.py');
    const ligandId = ligand.id || 'ligand';
    const outDir = path.resolve(__dirname, '..', 'prepared_ligand', ligandId, 'mgltools');
    fs.mkdirSync(outDir, { recursive: true });
    const outputPdb = path.join(outDir, `${ligandId}_prepared.pdb`);
    const outputPdbqt = path.join(outDir, `${ligandId}_prepared.pdbqt`);
    
    // --- MODIFICATION START ---
    // Get paths from environment variables
    const obabelPath = process.env.OBABEL_PATH;
    const mgltoolsPython = process.env.MGLTOOLS_PYTHON_PATH;
    const prepareLigand4Script = process.env.PREPARE_LIGAND4_SCRIPT_PATH;

    // Validate that the environment variables are set
    if (!obabelPath || !mgltoolsPython || !prepareLigand4Script) {
        throw new Error('Server configuration error: One or more required paths (OBABEL_PATH, MGLTOOLS_PYTHON_PATH, PREPARE_LIGAND4_SCRIPT_PATH) are not defined in the .env file.');
    }
    // --- MODIFICATION END ---

    if (ligand.smiles_string) {
      // Full pipeline: SMILES → PDB → PDBQT
      const args = [
        '--smiles', ligand.smiles_string,
        '--ligand-name', ligandId,
        '--output-pdb', outputPdb,
        '--output-pdbqt', outputPdbqt,
        '--obabel-path', obabelPath
      ];
      console.log('[pythonLigandWorker] Running full pipeline (SMILES → PDB → PDBQT)');
      const stdout = await runPythonProcess(pythonExecutable, ligandProcessorScript, args);
      const result = JSON.parse(stdout.trim());
      if (result.status !== 'success') throw new Error(result.error || 'Ligand preparation failed');
      parentPort.postMessage({
        status: 'success',
        pdb_file: result.output_pdb || null,
        pdbqt_file: result.output_pdbqt || null,
        input_smiles: ligand.smiles_string
      });
    } else if (ligand.prepared_pdb_path) {
      // Only PDBQT generation from existing PDB
      const pdbPath = ligand.prepared_pdb_path;
      const pdbqtPath = outputPdbqt;
      const mgltoolsCmd = [
        mgltoolsPython,
        prepareLigand4Script,
        '-l', pdbPath,
        '-o', pdbqtPath,
        '-A', 'hydrogens'
      ];
      console.log('[pythonLigandWorker] Generating PDBQT from existing PDB:', pdbPath);
      const proc = spawn(mgltoolsCmd[0], mgltoolsCmd.slice(1), { stdio: ['pipe', 'pipe', 'pipe'], timeout: 300000 });
      let stdout = '';
      let stderr = '';
      proc.stdout.on('data', (data) => { stdout += data.toString(); });
      proc.stderr.on('data', (data) => { stderr += data.toString(); });
      await new Promise((resolve, reject) => {
        proc.on('close', (code) => {
          if (code !== 0) {
            console.error(`[pythonLigandWorker] MGLTools prepare_ligand4.py failed:\n${stderr}`);
            reject(new Error('MGLTools prepare_ligand4.py failed: ' + stderr));
          } else {
            resolve();
          }
        });
        proc.on('error', reject);
      });
      if (!fs.existsSync(pdbqtPath)) throw new Error('MGLTools did not create the PDBQT file: ' + pdbqtPath);
      parentPort.postMessage({
        status: 'success',
        pdb_file: pdbPath,
        pdbqt_file: pdbqtPath,
        input_smiles: null
      });
    } else {
      throw new Error('No valid input: provide either smiles_string or prepared_pdb_path');
    }
  } catch (error) {
    parentPort.postMessage({
      status: 'error',
      error: error.message
    });
  }
}

run();
