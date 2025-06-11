const { parentPort, workerData } = require('worker_threads');
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs'); // Import fs for temporary file operations
const os = require('os'); // Import os for temporary directory creation

const { ligandSmiles, outputFormat } = workerData;

try {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'obabel-ligand-'));
  const inputSmilesFile = path.join(tempDir, 'input.smi');
  const outputPdbqtFile = path.join(tempDir, `output.${outputFormat}`);

  // Write SMILES string to a temporary file
  fs.writeFileSync(inputSmilesFile, ligandSmiles);

  let command = `obabel ${inputSmilesFile} -O ${outputPdbqtFile}`;
  const statusUpdates = {};

  // Add common preparation flags for ligands (e.g., adding hydrogens, calculating charges)
  // These flags are typically applied during conversion to PDBQT for docking
  command += ' -h'; // Add hydrogens
  command += ' -p 7.4'; // Set pH for protonation (common for docking)
  command += ' --gen3d'; // Generate 3D coordinates if not present

  // Apply output format
  command += ` -o ${outputFormat}`;

  // Execute the command
  execSync(command, { encoding: 'utf-8' });

  // Read the generated PDBQT content
  const pdbqtContent = fs.readFileSync(outputPdbqtFile, 'utf8');

  // Clean up temporary files
  fs.unlinkSync(inputSmilesFile);
  fs.unlinkSync(outputPdbqtFile);
  fs.rmdirSync(tempDir);

  parentPort.postMessage({ status: 'success', pdbqtContent, preparedSmiles: ligandSmiles });
} catch (error) {
  console.error('[obabelWorker] Error during ligand processing:', error.message);
  // Clean up temp directory on error too
  const tempDir = path.join(os.tmpdir(), 'obabel-ligand-'); // Reconstruct tempDir path
  if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
  }
  parentPort.postMessage({ status: 'error', error: error.message, statusUpdates: {} });
}