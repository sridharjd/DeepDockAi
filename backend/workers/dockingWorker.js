const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { v4: uuidv4 } = require('uuid');
const { spawn } = require('child_process');

// Combined PDB for visualization is now generated on-demand in the /docking/combined-pdb/:combinationId route.
// No changes needed in this worker for combined PDB visualization.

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
      let combinedFilePath = null;
      let combinedPdbPath = null;
      try {
        const proteinContent = fs.readFileSync(protein.prepared_pdbqt_path, 'utf8');
        const ligandContent = fs.readFileSync(outputFilePath, 'utf8');
        const modelMatch = ligandContent.match(/(MODEL[\s\S]*?ENDMDL)/);
        const topPose = modelMatch ? modelMatch[1] : ligandContent;
        // Only keep HETATM/ATOM/TER/END lines for ligand
        const ligandLines = topPose.split(/\r?\n/).filter(line => /^(HETATM|ATOM|TER|END)/.test(line));
        // Remove END from protein if present (to avoid duplicate END)
        const proteinLines = proteinContent.split(/\r?\n/).filter(line => !/^END\s*$/.test(line));
        // Combine protein and ligand
        const combinedContent = proteinLines.concat(ligandLines).join('\n') + '\nEND\n';
        const combinedFileName = `combined_complex_${combinationId}${pocketId ? `_${pocketId}` : ''}.pdbqt`;
        combinedFilePath = path.join(path.dirname(outputFilePath), combinedFileName);
        fs.writeFileSync(combinedFilePath, combinedContent, { mode: 0o666 });
        debugLog('Combined protein + ligand (single model) written to:', combinedFilePath);

        // --- Create combined PDB for visualization ---
        // Derive prepared protein PDB path from PDBQT path
        let preparedPdbPath = protein.prepared_pdbqt_path
          .replace(/\\/g, '/')
          .replace('/pdbqt/', '/pdb/')
          .replace('_prepared.pdbqt', '_prepared.pdb');
        if (!fs.existsSync(preparedPdbPath)) {
          // Try absolute path if not found
          preparedPdbPath = path.join(path.dirname(path.dirname(protein.prepared_pdbqt_path)), 'pdb', path.basename(protein.prepared_pdbqt_path).replace('_prepared.pdbqt', '_prepared.pdb'));
        }
        if (fs.existsSync(preparedPdbPath)) {
          // Write ligand pose to temp file
          const tmpDir = path.join(path.dirname(outputFilePath), 'tmp');
          if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
          const ligandPdbqtPath = path.join(tmpDir, `ligand_${combinationId}.pdbqt`);
          const ligandPdbPath = path.join(tmpDir, `ligand_${combinationId}.pdb`);
          fs.writeFileSync(ligandPdbqtPath, ligandLines.join('\n'), 'utf8');
          // Convert ligand PDBQT to PDB using Open Babel
          try {
            execSync(`obabel "${ligandPdbqtPath}" -O "${ligandPdbPath}"`);
            // Merge protein PDB and ligand PDB
            const proteinPdbLines = fs.readFileSync(preparedPdbPath, 'utf8').split(/\r?\n/).filter(l => !/^END\s*$/.test(l));
            const ligandPdbLines = fs.readFileSync(ligandPdbPath, 'utf8').split(/\r?\n/).filter(l => l.startsWith('HETATM'));
            const combinedPdbLines = proteinPdbLines.concat(ligandPdbLines).concat(['END']);
            combinedPdbPath = path.join(path.dirname(outputFilePath), `combined_complex_${combinationId}${pocketId ? `_${pocketId}` : ''}.pdb`);
            fs.writeFileSync(combinedPdbPath, combinedPdbLines.join('\n'), 'utf8');
            debugLog('Combined protein + ligand (PDB) written to:', combinedPdbPath);
          } catch (e) {
            debugLog('Open Babel conversion or PDB merge failed:', e.message);
          }
        } else {
          debugLog('Prepared protein PDB not found for combined PDB creation:', preparedPdbPath);
        }
      } catch (e) {
        console.error('[dockingWorker][DEBUG] Failed to create combined complex file:', e.message);
      }
      // Send output_pdbqt as the combined file (relative to backend root)
      let relCombinedPath = null;
      if (combinedFilePath) {
        relCombinedPath = path.relative(process.cwd(), combinedFilePath).replace(/\\/g, '/');
      }
      parentPort.postMessage({
        type: 'progress',
        combinationId,
        progress: 100,
        step: 'completed',
        message: `Docking completed for ${protein.name}${pocketId ? ` (pocket ${pocketId})` : ''} and ${ligand.name}`,
        binding_affinity: bindingAffinity,
        poses: poses,
        pocket_id: pocketId,
        output_pdbqt: relCombinedPath
      });
      resolve();
    });
  });
}

async function runDocking(jobId, combinations, docking_settings) {
  try {
    const resultsDir = path.join(process.cwd(), 'docking_results', jobId);
    fs.mkdirSync(resultsDir, { recursive: true });

    const jobTempDir = path.join(process.cwd(), 'docking_temp', jobId);
    if (!fs.existsSync(jobTempDir)) {
      fs.mkdirSync(jobTempDir, { recursive: true });
    }

    for (const combination of combinations) {
      const { 
        id: combinationId,
        protein_id, protein_name, protein_pdbqt_path, protein_pockets,
        ligand_id, ligand_name, ligand_pdbqt_path,
        pocket_id
      } = combination;

      parentPort.postMessage({
        type: 'progress',
        combinationId,
        progress: 0,
        step: 'starting',
        message: `Starting docking for ${protein_name} and ${ligand_name}`
      });

      if (!protein_pdbqt_path || !fs.existsSync(protein_pdbqt_path)) {
        throw new Error(`Protein PDBQT file not found: ${protein_pdbqt_path}`);
      }
      if (!ligand_pdbqt_path || !fs.existsSync(ligand_pdbqt_path)) {
        throw new Error(`Ligand PDBQT file not found: ${ligand_pdbqt_path}`);
      }

      let pocket = null;
      debugLog('Requested pocket_id:', pocket_id);
      debugLog('Protein pockets:', protein_pockets);
      if (!pocket_id) {
        // Fallback: use global grid settings
        let grid = null;
        if (combination.protein_grid_settings) {
          grid = typeof combination.protein_grid_settings === 'string' ? JSON.parse(combination.protein_grid_settings) : combination.protein_grid_settings;
        } else {
          // Default grid if not provided
          grid = {
            center: { x: 0, y: 0, z: 0 },
            size: { x: 20, y: 20, z: 20 }
          };
        }
        debugLog('Using global grid settings:', grid);
        const runTempDir = path.join(jobTempDir, `run_${combinationId}_global`);
        fs.mkdirSync(runTempDir, { recursive: true });
        const proteinInputPath = path.join(runTempDir, 'protein.pdbqt');
        const ligandInputPath = path.join(runTempDir, 'ligand.pdbqt');
        const logFilePath = path.join(runTempDir, 'docking_log.txt');
        const outputFilePath = path.join(resultsDir, `docked_${combinationId}_global.pdbqt`);
        fs.copyFileSync(protein_pdbqt_path, proteinInputPath);
        fs.copyFileSync(ligand_pdbqt_path, ligandInputPath);
        const vinaCommand = [
          'vina',
          '--receptor', proteinInputPath,
          '--ligand', ligandInputPath,
          '--out', outputFilePath,
          '--log', logFilePath,
          '--center_x', grid.center.x,
          '--center_y', grid.center.y,
          '--center_z', grid.center.z,
          '--size_x', grid.size.x,
          '--size_y', grid.size.y,
          '--size_z', grid.size.z,
          '--exhaustiveness', docking_settings.exhaustiveness || 8,
          '--num_modes', docking_settings.num_modes || 9
        ];
        debugLog('Vina command (global):', vinaCommand.join(' '));
        await runVinaAndHandle(
          vinaCommand,
          runTempDir,
          logFilePath,
          outputFilePath,
          { id: protein_id, name: protein_name, prepared_pdbqt_path: protein_pdbqt_path },
          { id: ligand_id, name: ligand_name },
          combinationId,
          null
        );
        fs.rmSync(runTempDir, { recursive: true, force: true });
        continue;
      }
      const pockets = typeof protein_pockets === 'string' ? JSON.parse(protein_pockets) : protein_pockets;
      debugLog('Available pocket IDs:', pockets.map(p => p.id));
      pocket = pockets.find(p => p.id && p.id.trim() === pocket_id.trim());
      if (!pocket) {
        throw new Error(
          `Pocket with ID "${pocket_id}" not found for protein ${protein_name}. Available: ${pockets.map(p => p.id).join(', ')}`
        );
      }
      if (!pocket.center || !pocket.size) {
        throw new Error(
          `Pocket "${pocket_id}" for protein ${protein_name} is missing center or size. Pocket: ${JSON.stringify(pocket)}`
        );
      }
      
      const runTempDir = path.join(jobTempDir, `run_${combinationId}`);
      fs.mkdirSync(runTempDir, { recursive: true });

      const proteinInputPath = path.join(runTempDir, 'protein.pdbqt');
      const ligandInputPath = path.join(runTempDir, 'ligand.pdbqt');
      const logFilePath = path.join(runTempDir, 'docking_log.txt');
      const outputFilePath = path.join(resultsDir, `docked_${combinationId}.pdbqt`);

      fs.copyFileSync(protein_pdbqt_path, proteinInputPath);
      fs.copyFileSync(ligand_pdbqt_path, ligandInputPath);

      const vinaCommand = [
        'vina',
        '--receptor', proteinInputPath,
        '--ligand', ligandInputPath,
        '--out', outputFilePath,
        '--log', logFilePath,
        '--center_x', pocket.center.x,
        '--center_y', pocket.center.y,
        '--center_z', pocket.center.z,
        '--size_x', pocket.size.x,
        '--size_y', pocket.size.y,
        '--size_z', pocket.size.z,
        '--exhaustiveness', docking_settings.exhaustiveness || 8,
        '--num_modes', docking_settings.num_modes || 9
      ];

      debugLog('Vina command:', vinaCommand.join(' '));
      
      await runVinaAndHandle(
        vinaCommand,
        runTempDir,
        logFilePath,
        outputFilePath,
        { id: protein_id, name: protein_name, prepared_pdbqt_path: protein_pdbqt_path },
        { id: ligand_id, name: ligand_name },
        combinationId,
        pocket_id
      );

      fs.rmSync(runTempDir, { recursive: true, force: true });
    }

    parentPort.postMessage({ status: 'success', message: 'All docking combinations processed.' });
  } catch (error) {
    console.error('[dockingWorker] Docking failed:', error);
    parentPort.postMessage({ status: 'error', message: error.message });
  }
}

const { jobId, combinations, docking_settings } = workerData;
runDocking(jobId, combinations, docking_settings);
