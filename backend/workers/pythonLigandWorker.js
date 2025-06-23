const { parentPort, workerData } = require('worker_threads');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const { ligand } = workerData;

// console.log('[obabelWorker] Received openBabelPath:', openBabelPath);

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
    const smiles = ligand.smiles_string;
    const ligandId = ligand.id || 'ligand';
    const outDir = path.resolve(__dirname, '..', 'prepared_ligand', ligandId, 'mgltools');
    fs.mkdirSync(outDir, { recursive: true });
    const outputFile = path.join(outDir, `${ligandId}_prepared.pdbqt`);
    const obabelPath = 'C:\\Program Files (x86)\\MGLTools-1.5.7\\OpenBabel-2.3.2\\obabel.exe';

    const args = [
      ligandProcessorScript,
      '--smiles', smiles,
      '--ligand-name', ligandId,
      '--output', outputFile,
      '--obabel-path', obabelPath
    ];

    const stdout = await runPythonProcess(pythonExecutable, ligandProcessorScript, args.slice(1));
    const result = JSON.parse(stdout.trim());
    if (result.status !== 'success') throw new Error(result.error || 'Ligand preparation failed');
    parentPort.postMessage({
      status: 'success',
      pdbqt_file: outputFile,
      input_smiles: smiles
    });
  } catch (error) {
    parentPort.postMessage({
      status: 'error',
      error: error.message
    });
  }
}

run();
