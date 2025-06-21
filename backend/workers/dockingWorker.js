const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { v4: uuidv4 } = require('uuid');
const { spawn } = require('child_process');

if (isMainThread) {
  throw new Error('This file should only be run as a Worker thread');
}

// New base temp directory for docking jobs
const dockingTempBase = path.join(__dirname, '../docking_temp');
if (!fs.existsSync(dockingTempBase)) {
  fs.mkdirSync(dockingTempBase, { recursive: true });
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

// Add debug logging to each step
function debugLog(message, ...args) {
  console.log(`[dockingWorker][DEBUG] ${message}`, ...args);
}

function runVinaAndHandle(
  vinaCommand,
  cwd,
  logFilePath,
  outputFilePath,
  protein,
  ligand,
  combinationId,
  pocketId
) {
  return new Promise((resolve) => {
    const { parentPort } = require('worker_threads');
    const { spawn } = require('child_process');
    const fs = require('fs');

    let vinaStdout = '';
    let vinaStderr = '';
    const vinaProcess = spawn(vinaCommand[0], vinaCommand.slice(1), { cwd });
    vinaProcess.stdout.on('data', (data) => { vinaStdout += data.toString(); });
    vinaProcess.stderr.on('data', (data) => { vinaStderr += data.toString(); });

    vinaProcess.on('close', (code) => {
      console.log('[dockingWorker][DEBUG] Vina process exited with code:', code);
      console.log('[dockingWorker][DEBUG] Vina stdout:', vinaStdout);
      console.log('[dockingWorker][DEBUG] Vina stderr:', vinaStderr);

      let logContent = '';
      try {
        logContent = fs.readFileSync(logFilePath, 'utf8');
        debugLog('Vina log contents:', logContent);
      } catch (e) {
        console.log('[dockingWorker][DEBUG] Failed to read log file:', e.message);
      }
      // Improved regex: match lines with optional leading whitespace, 3+ columns of numbers
      const poseLines = [];
      const logLines = logContent.split('\n');
      for (const line of logLines) {
        // Match lines like: '   1         -3.8      0.000      0.000'
        const match = line.match(/^\s*\d+\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)/);
        if (match) {
          poseLines.push(match);
        }
      }
      const poses = poseLines.map((match, idx) => ({
        rank: idx + 1,
        binding_affinity: parseFloat(match[1]),
        rmsd_lb: parseFloat(match[2]),
        rmsd_ub: parseFloat(match[3]),
        pose_file_path: outputFilePath,
        protein_id: protein.id,
        ligand_id: ligand.id,
        pocket_id: pocketId
      }));
      const bindingAffinity = poses.length > 0 ? poses[0].binding_affinity : null;
      debugLog('Parsed poses:', poses);
      debugLog('Parsed binding affinity:', bindingAffinity);
      parentPort.postMessage({
        type: 'progress',
        combinationId,
        progress: 100,
        step: 'completed',
        message: `Docking completed for ${protein.name}${pocketId ? ` (pocket ${pocketId})` : ''} and ${ligand.name}`,
        binding_affinity: bindingAffinity,
        poses: poses,
        pocket_id: pocketId
      });

      // Clean up output/log files for this run
      try { fs.unlinkSync(logFilePath); } catch (e) { console.log('[dockingWorker][DEBUG] Failed to delete logFilePath:', e.message); }
      // Do NOT delete outputFilePath so it remains for visualization
      // try { fs.unlinkSync(outputFilePath); } catch (e) { console.log('[dockingWorker][DEBUG] Failed to delete outputFilePath:', e.message); }

      // Create combined PDBQT: prepared protein + top pose ligand
      try {
        const proteinContent = fs.readFileSync(protein.prepared_pdbqt_path, 'utf8');
        const ligandContent = fs.readFileSync(outputFilePath, 'utf8');
        // Extract first MODEL block from ligandContent
        const modelMatch = ligandContent.match(/(MODEL[\s\S]*?ENDMDL)/);
        const topPose = modelMatch ? modelMatch[1] : ligandContent;
        const combinedContent = proteinContent + '\n' + topPose;
        const combinedFileName = `combined_complex_${combinationId}${pocketId ? `_${pocketId}` : ''}.pdbqt`;
        const combinedFilePath = path.join(path.dirname(outputFilePath), combinedFileName);
        fs.writeFileSync(combinedFilePath, combinedContent, { mode: 0o666 });
        debugLog('Combined protein + top pose ligand written to:', combinedFilePath);
      } catch (e) {
        console.error('[dockingWorker][DEBUG] Failed to create combined complex file:', e.message);
      }
      resolve();
    });
  });
}

async function runDocking(jobId, combinations, docking_settings) {
  try {
    const resultsDir = path.join(process.cwd(), 'docking_results', jobId);
    fs.mkdirSync(resultsDir, { recursive: true });

    // For each job, create a unique temp directory
    const jobTempDir = path.join(dockingTempBase, jobId);
    if (!fs.existsSync(jobTempDir)) {
      fs.mkdirSync(jobTempDir, { recursive: true });
    }

    for (const combination of combinations) {
      const { id: combinationId, protein, ligands, pocket, pocket_id } = combination;
      const ligand = ligands[0]; // Assuming one ligand per combination for now

      console.log(`[dockingWorker] Starting combination ${combinationId} for protein ${protein.name} and ligand ${ligand.name}`);

      const proteinPdbqtPath = protein.prepared_pdbqt_path;
      const ligandPdbqtPath = ligand.prepared_pdbqt_path;

      if (!proteinPdbqtPath || !fs.existsSync(proteinPdbqtPath)) {
        console.error(`[dockingWorker] Protein PDBQT file not found: ${proteinPdbqtPath}`);
        throw new Error(`Protein PDBQT file not found for combination ${combinationId}: ${proteinPdbqtPath}`);
      }
      if (!ligandPdbqtPath || !fs.existsSync(ligandPdbqtPath)) {
        console.error(`[dockingWorker] Ligand PDBQT file not found: ${ligandPdbqtPath}`);
        throw new Error(`Ligand PDBQT file not found for combination ${combinationId}: ${ligandPdbqtPath}`);
      }

      // Read the content from the files
      debugLog('Reading protein and ligand PDBQT files...', proteinPdbqtPath, ligandPdbqtPath);
      debugLog('Checking protein PDBQT existence:', fs.existsSync(proteinPdbqtPath), 'Size:', fs.existsSync(proteinPdbqtPath) ? fs.statSync(proteinPdbqtPath).size : 'N/A');
      debugLog('Checking ligand PDBQT existence:', fs.existsSync(ligandPdbqtPath), 'Size:', fs.existsSync(ligandPdbqtPath) ? fs.statSync(ligandPdbqtPath).size : 'N/A');
      const proteinPdbqtContent = fs.readFileSync(proteinPdbqtPath, 'utf8');
      const ligandPdbqtContent = fs.readFileSync(ligandPdbqtPath, 'utf8');

      // Use this directory for all temp files
      const proteinInputPath = path.join(jobTempDir, `protein_${protein.id}.pdbqt`);
      const ligandInputPath = path.join(jobTempDir, `ligand_${ligand.id}.pdbqt`);
      fs.writeFileSync(proteinInputPath, proteinPdbqtContent);
      fs.writeFileSync(ligandInputPath, ligandPdbqtContent);
      await new Promise(res => setTimeout(res, 1000));
      try {
        const fd = fs.openSync(proteinInputPath, 'r');
        fs.closeSync(fd);
        debugLog('Successfully opened and closed proteinInputPath right before Vina:', proteinInputPath);
      } catch (e) {
        debugLog('Failed to open proteinInputPath right before Vina:', e.message);
      }

      if (pocket && pocket.center && pocket.size) {
        // Use pocket-specific grid
        const runTempDir = path.join(jobTempDir, `run_${combinationId}_${pocket_id}`);
        if (!fs.existsSync(runTempDir)) {
          fs.mkdirSync(runTempDir, { recursive: true, mode: 0o777 });
        }
        const proteinInputPath = path.join(runTempDir, 'protein.pdbqt');
        const ligandInputPath = path.join(runTempDir, 'ligand.pdbqt');
        const logFilePath = path.join(runTempDir, 'docking_log.txt');
        const outputFilePath = path.join(resultsDir, `docked_complex_${combinationId}_${pocket_id}.pdbqt`);
        fs.writeFileSync(proteinInputPath, proteinPdbqtContent, { mode: 0o666 });
        fs.writeFileSync(ligandInputPath, ligandPdbqtContent, { mode: 0o666 });
        fs.writeFileSync(logFilePath, '', { mode: 0o666 });
        await new Promise(res => setTimeout(res, 1000));
        try {
          const fd = fs.openSync(proteinInputPath, 'r');
          fs.closeSync(fd);
          debugLog('Successfully opened and closed proteinInputPath right before Vina:', proteinInputPath);
        } catch (e) {
          debugLog('Failed to open proteinInputPath right before Vina:', e.message);
        }
        const vinaCommand = [
          'vina',
          '--receptor', proteinInputPath.replace(/\\/g, '/'),
          '--ligand', ligandInputPath.replace(/\\/g, '/'),
          '--out', outputFilePath.replace(/\\/g, '/'),
          '--log', logFilePath.replace(/\\/g, '/'),
          '--center_x', pocket.center.x,
          '--center_y', pocket.center.y,
          '--center_z', pocket.center.z,
          '--size_x', pocket.size.x,
          '--size_y', pocket.size.y,
          '--size_z', pocket.size.z,
          '--exhaustiveness', docking_settings.exhaustiveness || 8,
          '--num_modes', docking_settings.num_modes || 9
        ];
        if (docking_settings.energy_range) {
          vinaCommand.push('--energy_range', docking_settings.energy_range);
        }
        debugLog('Vina command:', vinaCommand.join(' '));
        parentPort.postMessage({
          type: 'progress',
          combinationId,
          progress: 0,
          step: 'starting',
          message: `Starting docking for ${protein.name} (pocket ${pocket_id}) and ${ligand.name}`,
        });
        await runVinaAndHandle(
          vinaCommand,
          runTempDir,
          logFilePath,
          outputFilePath,
          protein,
          ligand,
          combinationId,
          pocket_id
        );
        try { fs.rmSync(runTempDir, { recursive: true, force: true }); } catch (e) { debugLog('Failed to delete runTempDir:', e.message); }
      } else {
        // Fallback: run docking with global settings if no pockets selected
        const runTempDir = path.join(jobTempDir, `run_${combinationId}_global`);
        if (!fs.existsSync(runTempDir)) {
          fs.mkdirSync(runTempDir, { recursive: true, mode: 0o777 });
        }
        const proteinInputPath = path.join(runTempDir, 'protein.pdbqt');
        const ligandInputPath = path.join(runTempDir, 'ligand.pdbqt');
        const logFilePath = path.join(runTempDir, 'docking_log.txt');
        const outputFilePath = path.join(resultsDir, `docked_complex_${combinationId}_global.pdbqt`);
        fs.writeFileSync(proteinInputPath, proteinPdbqtContent, { mode: 0o666 });
        fs.writeFileSync(ligandInputPath, ligandPdbqtContent, { mode: 0o666 });
        fs.writeFileSync(logFilePath, '', { mode: 0o666 });
        await new Promise(res => setTimeout(res, 1000));
        try {
          const fd = fs.openSync(proteinInputPath, 'r');
          fs.closeSync(fd);
          debugLog('Successfully opened and closed proteinInputPath right before Vina:', proteinInputPath);
        } catch (e) {
          debugLog('Failed to open proteinInputPath right before Vina:', e.message);
        }
        const vinaCommand = [
          'vina',
          '--receptor', proteinInputPath.replace(/\\/g, '/'),
          '--ligand', ligandInputPath.replace(/\\/g, '/'),
          '--out', outputFilePath.replace(/\\/g, '/'),
          '--log', logFilePath.replace(/\\/g, '/'),
          '--center_x', docking_settings.center_x,
          '--center_y', docking_settings.center_y,
          '--center_z', docking_settings.center_z,
          '--size_x', docking_settings.size_x,
          '--size_y', docking_settings.size_y,
          '--size_z', docking_settings.size_z,
          '--exhaustiveness', docking_settings.exhaustiveness || 8,
          '--num_modes', docking_settings.num_modes || 9
        ];
        if (docking_settings.energy_range) {
          vinaCommand.push('--energy_range', docking_settings.energy_range);
        }
        debugLog('Vina command:', vinaCommand.join(' '));
        parentPort.postMessage({
          type: 'progress',
          combinationId,
          progress: 0,
          step: 'starting',
          message: `Starting docking for ${protein.name} and ${ligand.name}`,
        });
        await runVinaAndHandle(
          vinaCommand,
          runTempDir,
          logFilePath,
          outputFilePath,
          protein,
          ligand,
          combinationId,
          null
        );
        try { fs.rmSync(runTempDir, { recursive: true, force: true }); } catch (e) { debugLog('Failed to delete runTempDir:', e.message); }
      }
    }

    parentPort.postMessage({ status: 'success', message: 'All docking combinations processed.' });

  } catch (error) {
    console.error('[dockingWorker] Error during docking:', error.message);
    parentPort.postMessage({ status: 'error', error: error.message });
  }
}

// Start docking process
runDocking(workerData.jobId, workerData.combinations, workerData.docking_settings);
