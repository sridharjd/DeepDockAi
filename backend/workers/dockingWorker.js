const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

if (isMainThread) {
  throw new Error('This file should only be run as a Worker thread');
}

function logProgress(step, progress, message) {
  console.log(`[${step}] ${progress}% - ${message}`);
  parentPort.postMessage({
    type: 'progress',
    step,
    progress,
    message
  });
}

async function runCommand(command, args, input = null) {
  return new Promise((resolve, reject) => {
    console.log(`Running command: ${command} ${args.join(' ')}`);
    const process = spawn(command, args);
    
    let stdout = '';
    let stderr = '';
    
    if (input) {
      console.log('Writing input to stdin:', input);
      process.stdin.write(input);
      process.stdin.end();
    }
    
    process.stdout.on('data', (data) => {
      const output = data.toString();
      console.log(`stdout: ${output}`);
      stdout += output;
    });
    
    process.stderr.on('data', (data) => {
      const output = data.toString();
      console.error(`stderr: ${output}`);
      stderr += output;
    });
    
    process.on('close', (code) => {
      console.log(`Command exited with code ${code}`);
      if (code === 0) {
        resolve(stdout);
      } else {
        reject(new Error(`Command failed with code ${code}: ${stderr}`));
      }
    });
    
    process.on('error', (error) => {
      console.error('Command error:', error);
      reject(error);
    });
  });
}

async function runDocking() {
  const { jobId, protein, ligand, docking_settings } = workerData;
  
  try {
    logProgress('initialization', 0, 'Starting docking process...');
    console.log('Job data:', { jobId, protein: protein.name, ligand: ligand.name });
    
    // Create temporary directory for docking files
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'docking-'));
    logProgress('setup', 10, `Created temporary directory: ${tempDir}`);
    console.log('Temporary directory created:', tempDir);
    
    // Write protein PDBQT file
    const proteinFile = path.join(tempDir, 'protein.pdbqt');
    console.log('Writing protein file:', proteinFile);
    if (!protein.prepared_pdbqt) {
      throw new Error('No prepared PDBQT content available for protein');
    }
    console.log('Protein PDBQT content length:', protein.prepared_pdbqt.length);
    fs.writeFileSync(proteinFile, protein.prepared_pdbqt);
    logProgress('setup', 20, 'Protein PDBQT file created');
    
    // Prepare ligand PDBQT file
    const ligandPDBQT = path.join(tempDir, 'ligand.pdbqt');

    if (ligand.pdbqt_content) {
      logProgress('ligand_preparation', 30, 'Using pre-generated ligand PDBQT content...');
      fs.writeFileSync(ligandPDBQT, ligand.pdbqt_content);
      logProgress('ligand_preparation', 60, 'Ligand PDBQT file created from content');
    } else if (ligand.prepared_smiles) {
      // Fallback to converting SMILES to PDBQT using OpenBabel if no pdbqt_content
      const ligandSDF = path.join(tempDir, 'ligand.sdf');
      
      logProgress('ligand_preparation', 30, 'Converting ligand SMILES to 3D SDF...');
      console.log('Converting SMILES:', ligand.prepared_smiles);
      // First convert SMILES to SDF with 3D coordinates
      try {
        await runCommand('obabel', [
          '-ismi', 
          '--gen3d',
          '-osdf',
          '-O', ligandSDF
        ], ligand.prepared_smiles);
        logProgress('ligand_preparation', 40, 'SMILES to SDF conversion completed');
      } catch (error) {
        console.error('SMILES to SDF conversion failed:', error);
        throw new Error(`SMILES to SDF conversion failed: ${error.message}`);
      }
      
      logProgress('ligand_preparation', 50, 'Converting SDF to PDBQT...');
      try {
        await runCommand('obabel', [
          ligandSDF,
          '-opdbqt',
          '-O', ligandPDBQT
        ]);
        logProgress('ligand_preparation', 60, 'SDF to PDBQT conversion completed');
      } catch (error) {
        console.error('SDF to PDBQT conversion failed:', error);
        throw new Error(`SDF to PDBQT conversion failed: ${error.message}`);
      }
    } else {
      throw new Error('No PDBQT content or SMILES string available for ligand');
    }
    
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
    
    logProgress('configuration', 70, 'Creating Vina configuration...');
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
    
    console.log('Writing Vina config:', configFile);
    fs.writeFileSync(configFile, vinaConfig);
    logProgress('configuration', 80, 'Vina configuration created');
    
    // Run vina
    logProgress('docking', 85, 'Starting Vina docking...');
    const vinaPath = process.env.VINA_PATH || 'vina';
    console.log('Using Vina path:', vinaPath);
    try {
      await runCommand(vinaPath, ['--config', configFile]);
      logProgress('docking', 95, 'Vina docking completed');
    } catch (error) {
      console.error('Vina docking failed:', error);
      throw new Error(`Vina docking failed: ${error.message}`);
    }
    
    // Read results
    logProgress('results', 97, 'Reading docking results...');
    console.log('Reading output files...');
    const outputPDBQT = fs.readFileSync(outputFile, 'utf8');
    const logContent = fs.readFileSync(logFile, 'utf8');
    console.log('Output files read successfully');
    
    // Parse binding affinity from log
    const bindingAffinityMatch = logContent.match(/^\s*1\s+(-?\d+\.?\d*)/m);
    const bindingAffinity = bindingAffinityMatch ? parseFloat(bindingAffinityMatch[1]) : null;
    console.log('Binding affinity:', bindingAffinity);
    
    // Parse poses from output PDBQT
    const poses = parseVinaOutput(outputPDBQT);
    console.log('Number of poses:', poses.length);
    
    logProgress('cleanup', 99, 'Cleaning up temporary files...');
    // Clean up temporary files
    fs.rmSync(tempDir, { recursive: true, force: true });
    console.log('Temporary files cleaned up');
    
    logProgress('completed', 100, 'Docking process completed successfully');
    parentPort.postMessage({
      type: 'result',
      status: 'success',
      binding_affinity: bindingAffinity,
      output_pdbqt: outputPDBQT,
      poses: poses,
      log: logContent
    });
    
  } catch (error) {
    console.error('Docking worker error:', error);
    parentPort.postMessage({
      type: 'error',
      error: error.message
    });
  }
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
