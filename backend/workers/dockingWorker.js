const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { v4: uuidv4 } = require('uuid');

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

async function runDocking(jobId, combinations, docking_settings) {
  try {
    const resultsDir = path.join(process.cwd(), 'docking_results', jobId);
    fs.mkdirSync(resultsDir, { recursive: true });

    for (const combination of combinations) {
      const { id: combinationId, protein, ligands } = combination;
      const ligand = ligands[0]; // Assuming one ligand per combination for now

      const proteinPdbqtPath = protein.prepared_pdbqt_path;
      const ligandPdbqtPath = ligand.prepared_pdbqt_path;

      if (!proteinPdbqtPath || !fs.existsSync(proteinPdbqtPath)) {
        throw new Error(`Protein PDBQT file not found for combination ${combinationId}: ${proteinPdbqtPath}`);
      }
      if (!ligandPdbqtPath || !fs.existsSync(ligandPdbqtPath)) {
        throw new Error(`Ligand PDBQT file not found for combination ${combinationId}: ${ligandPdbqtPath}`);
      }

      // Read the content from the files
      const proteinPdbqtContent = fs.readFileSync(proteinPdbqtPath, 'utf8');
      const ligandPdbqtContent = fs.readFileSync(ligandPdbqtPath, 'utf8');

      // Create a temporary directory for the current docking run
      const tempDockDir = fs.mkdtempSync(path.join(os.tmpdir(), `docking-job-${combinationId}-`));
      const proteinInputPath = path.join(tempDockDir, `protein_${protein.id}.pdbqt`);
      const ligandInputPath = path.join(tempDockDir, `ligand_${ligand.id}.pdbqt`);
      const logFilePath = path.join(tempDockDir, `docking_log_${combinationId}.txt`);
      const outputFilePath = path.join(resultsDir, `docked_complex_${combinationId}.pdbqt`);

      // Write protein and ligand PDBQT content to temporary files
      fs.writeFileSync(proteinInputPath, proteinPdbqtContent);
      fs.writeFileSync(ligandInputPath, ligandPdbqtContent);

      // Define autodock_vina command. Assuming vina is in PATH or accessible.
      let vinaCommand = `vina \
        --receptor ${proteinInputPath} \
        --ligand ${ligandInputPath} \
        --out ${outputFilePath} \
        --log ${logFilePath}`;

      // Add docking settings from workerData
      if (docking_settings.center_x) vinaCommand += ` --center_x ${docking_settings.center_x}`;
      if (docking_settings.center_y) vinaCommand += ` --center_y ${docking_settings.center_y}`;
      if (docking_settings.center_z) vinaCommand += ` --center_z ${docking_settings.center_z}`;
      if (docking_settings.size_x) vinaCommand += ` --size_x ${docking_settings.size_x}`;
      if (docking_settings.size_y) vinaCommand += ` --size_y ${docking_settings.size_y}`;
      if (docking_settings.size_z) vinaCommand += ` --size_z ${docking_settings.size_z}`;
      if (docking_settings.exhaustiveness) vinaCommand += ` --exhaustiveness ${docking_settings.exhaustiveness}`;
      if (docking_settings.num_modes) vinaCommand += ` --num_modes ${docking_settings.num_modes}`;
      if (docking_settings.energy_range) vinaCommand += ` --energy_range ${docking_settings.energy_range}`;

      // Report initial progress for this combination
      parentPort.postMessage({
        type: 'progress',
        combinationId,
        progress: 0,
        step: 'starting',
        message: `Starting docking for ${protein.name} and ${ligand.name}`,
      });

      // Execute the Vina command
      const { stdout, stderr } = execSync(vinaCommand, { encoding: 'utf-8', cwd: tempDockDir });

      // Parse Vina log file to extract binding affinity and poses
      const logContent = fs.readFileSync(logFilePath, 'utf8');
      const bindingAffinityMatch = logContent.match(/\n-?\d+\.\d+\s+-?\d+\.\d+\s+-?\d+\.\d+/);
      const bindingAffinity = bindingAffinityMatch ? parseFloat(bindingAffinityMatch[0].trim().split(/\s+/)[0]) : null;

      // Simple parsing for poses (this part might need more robust parsing based on actual Vina output)
      const poses = [];
      const poseMatches = logContent.matchAll(/\n(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)/g);
      let poseRank = 1;
      for (const match of poseMatches) {
        if (poseRank > 1) { // Skip the first match which is the best affinity
          poses.push({
            rank: poseRank -1,
            binding_affinity: parseFloat(match[1]),
            rmsd: parseFloat(match[2]),
            ligand_efficiency: parseFloat(match[3]),
            pose_file_path: outputFilePath, // Assuming the output file contains all poses
            protein_id: protein.id,
            ligand_id: ligand.id,
          });
        }
        poseRank++;
      }

      // Report completion for this combination
      parentPort.postMessage({
        type: 'progress',
        combinationId,
        progress: 100,
        step: 'completed',
        message: `Docking completed for ${protein.name} and ${ligand.name}`,
        binding_affinity: bindingAffinity, // Pass binding affinity for individual combination update
        poses: poses,
      });

      // Clean up temporary files and directory
      fs.unlinkSync(proteinInputPath);
      fs.unlinkSync(ligandInputPath);
      fs.unlinkSync(logFilePath);
      fs.rmdirSync(tempDockDir, { recursive: true });
    }

    parentPort.postMessage({ status: 'success', message: 'All docking combinations processed.' });

  } catch (error) {
    console.error('[dockingWorker] Error during docking:', error.message);
    parentPort.postMessage({ status: 'error', error: error.message });
  }
}

// Start docking process
runDocking(workerData.jobId, workerData.combinations, workerData.docking_settings);
