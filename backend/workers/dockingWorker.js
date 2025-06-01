
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

if (isMainThread) {
  throw new Error('This file should only be run as a Worker thread');
}

async function runDocking() {
  const { jobId, protein, ligand, docking_settings } = workerData;
  
  try {
    // Create temporary directory for docking files
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'docking-'));
    
    // Write protein PDBQT file
    const proteinFile = path.join(tempDir, 'protein.pdbqt');
    fs.writeFileSync(proteinFile, protein.prepared_sequence);
    
    // Convert ligand SMILES to PDBQT using OpenBabel
    const ligandSDF = path.join(tempDir, 'ligand.sdf');
    const ligandPDBQT = path.join(tempDir, 'ligand.pdbqt');
    
    // First convert SMILES to SDF with 3D coordinates
    await runCommand('obabel', [
      '-ismi', 
      '--gen3d',
      '-osdf',
      '-O', ligandSDF
    ], ligand.prepared_smiles);
    
    // Then convert SDF to PDBQT
    await runCommand('obabel', [
      ligandSDF,
      '-opdbqt',
      '-O', ligandPDBQT
    ]);
    
    // Prepare vina configuration
    const configFile = path.join(tempDir, 'config.txt');
    const outputFile = path.join(tempDir, 'output.pdbqt');
    const logFile = path.join(tempDir, 'log.txt');
    
    // Parse grid settings from protein
    const gridSettings = protein.grid_settings ? JSON.parse(protein.grid_settings) : {};
    const center_x = gridSettings.center_x || 0;
    const center_y = gridSettings.center_y || 0;
    const center_z = gridSettings.center_z || 0;
    const size_x = gridSettings.size_x || 20;
    const size_y = gridSettings.size_y || 20;
    const size_z = gridSettings.size_z || 20;
    
    // Create vina config file
    const vinaConfig = `receptor = ${proteinFile}
ligand = ${ligandPDBQT}
out = ${outputFile}
log = ${logFile}

center_x = ${center_x}
center_y = ${center_y}
center_z = ${center_z}

size_x = ${size_x}
size_y = ${size_y}
size_z = ${size_z}

exhaustiveness = ${docking_settings.exhaustiveness || 8}
num_modes = ${docking_settings.num_modes || 9}
`;
    
    fs.writeFileSync(configFile, vinaConfig);
    
    // Run vina
    const vinaPath = process.env.VINA_PATH || 'vina';
    await runCommand(vinaPath, ['--config', configFile]);
    
    // Read results
    const outputPDBQT = fs.readFileSync(outputFile, 'utf8');
    const logContent = fs.readFileSync(logFile, 'utf8');
    
    // Parse binding affinity from log
    const bindingAffinityMatch = logContent.match(/^\s*1\s+(-?\d+\.?\d*)/m);
    const bindingAffinity = bindingAffinityMatch ? parseFloat(bindingAffinityMatch[1]) : null;
    
    // Parse poses from output PDBQT
    const poses = parseVinaOutput(outputPDBQT);
    
    // Clean up temporary files
    fs.rmSync(tempDir, { recursive: true, force: true });
    
    parentPort.postMessage({
      status: 'success',
      binding_affinity: bindingAffinity,
      output_pdbqt: outputPDBQT,
      poses: poses,
      log: logContent
    });
    
  } catch (error) {
    console.error('Docking worker error:', error);
    parentPort.postMessage({
      status: 'error',
      error: error.message
    });
  }
}

function runCommand(command, args, input = null) {
  return new Promise((resolve, reject) => {
    const process = spawn(command, args);
    
    let stdout = '';
    let stderr = '';
    
    if (input) {
      process.stdin.write(input);
      process.stdin.end();
    }
    
    process.stdout.on('data', (data) => {
      stdout += data.toString();
    });
    
    process.stderr.on('data', (data) => {
      stderr += data.toString();
    });
    
    process.on('close', (code) => {
      if (code === 0) {
        resolve(stdout);
      } else {
        reject(new Error(`Command failed with code ${code}: ${stderr}`));
      }
    });
    
    process.on('error', (error) => {
      reject(error);
    });
  });
}

function parseVinaOutput(pdbqtContent) {
  const poses = [];
  const models = pdbqtContent.split('MODEL');
  
  for (let i = 1; i < models.length; i++) {
    const model = models[i];
    const lines = model.split('\n');
    
    // Extract REMARK line with binding affinity
    const remarkLine = lines.find(line => line.startsWith('REMARK VINA RESULT:'));
    if (remarkLine) {
      const parts = remarkLine.trim().split(/\s+/);
      if (parts.length >= 4) {
        poses.push({
          mode: i,
          binding_affinity: parseFloat(parts[3]),
          rmsd_lower: parts[4] ? parseFloat(parts[4]) : null,
          rmsd_upper: parts[5] ? parseFloat(parts[5]) : null
        });
      }
    }
  }
  
  return poses;
}

// Start the docking process
runDocking();
