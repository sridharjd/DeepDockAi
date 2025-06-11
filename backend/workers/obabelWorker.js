const { ligandSmiles, outputFormat, ligandId, preparationSettings } = workerData;

async function run() {
  // Define output directory for prepared ligands
  const preparedLigandDir = path.join(process.cwd(), 'prepared_ligand', ligandId);
  await fs.mkdir(preparedLigandDir, { recursive: true });

  const inputSmilesFile = path.join(preparedLigandDir, 'input.smi');
  const outputPdbqtFile = path.join(preparedLigandDir, `output.${outputFormat}`);

  try {
    // Write SMILES string to a temporary file
    await fs.writeFile(inputSmilesFile, ligandSmiles);

    // Construct the OpenBabel command using 'conda run'
    // Assumes 'conda' is in the system's PATH. 'openbabel_env' is the name of your conda environment.
    let command = `conda run -n openbabel_env obabel ${inputSmilesFile} -O ${outputPdbqtFile}`;

    if (preparationSettings.assign_charges) {
      command += ' --partialcharge gasteiger';
      if (preparationSettings.ph) {
        command += ` -p ${preparationSettings.ph}`;
      } else {
        command += ' -h'; // Add hydrogens for protonation if pH not specified
      }
    } else if (preparationSettings.add_hydrogens) {
      command += ' -h'; // Just add hydrogens without charge assignment
    }

    if (preparationSettings.generate_conformers) {
      command += ' --gen3d';
      if (preparationSettings.max_conformers) {
        command += ` -n ${preparationSettings.max_conformers}`;
      }
    }

    console.log(`[obabelWorker] Executing command: ${command}`);

    const stdout = execSync(command, { encoding: 'utf8' });
    console.log('[obabelWorker] OpenBabel stdout:', stdout);

    // Read the prepared PDBQT content (or whatever format was requested)
    const preparedLigandContent = await fs.readFile(outputPdbqtFile, 'utf8');

    // Clean up temporary files
    await fs.unlink(inputSmilesFile);

    parentPort.postMessage({ status: 'success', preparedLigandPath: outputPdbqtFile, preparedSmiles: ligandSmiles });

  } catch (error) {
    console.error('[obabelWorker] Error during ligand processing:', error.message);
    // Clean up the prepared ligand directory on error
    if (await fs.access(preparedLigandDir, fs.constants.R_OK)) {
        await fs.rm(preparedLigandDir, { recursive: true, force: true });
    }
    parentPort.postMessage({ status: 'error', error: error.message });
  }
}

run(); 