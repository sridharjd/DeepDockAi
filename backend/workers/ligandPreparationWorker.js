const { parentPort, workerData } = require('worker_threads');
const { execSync } = require('child_process');
const fs = require('fs').promises;
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const { ligand, preparation_settings, rdkitModule } = workerData;
const rdkit = rdkitModule; // Use the passed RDKit instance

async function run() {
  const workDir = path.join(__dirname, '../temp');
  const filesDir = path.join(__dirname, '../files');
  const inputId = ligand.id || uuidv4();
  const inputFile = path.join(workDir, `input_${inputId}.smi`);
  const prepOutputFile = path.join(workDir, `output_${inputId}.${preparation_settings.output_format?.toLowerCase() || 'pdbqt'}`);

  // Ensure directories exist
  await fs.mkdir(workDir, { recursive: true }).catch(() => {});
  await fs.mkdir(filesDir, { recursive: true }).catch(() => {});

  let properties = {
    molecular_weight: null,
    logP: null,
    hbd: null,
    hba: null,
    rotatable_bonds: null,
    tpsa: null
  };

  try {
    // Validate SMILES
    if (!ligand.smiles_string) {
      throw new Error('No SMILES string available for ligand preparation');
    }

    // Calculate properties using RDKit
    try {
      const mol = rdkit.get_mol(ligand.smiles_string);
      if (!mol.is_valid()) {
        throw new Error('Invalid SMILES string');
      }

      properties = {
        molecular_weight: parseFloat(mol.get_mol_weight()) || null,
        logP: parseFloat(mol.get_logp()) || null,
        hbd: parseInt(mol.get_num_hbd()) || null,
        hba: parseInt(mol.get_num_hba()) || null,
        rotatable_bonds: parseInt(mol.get_num_rotatable_bonds()) || null,
        tpsa: parseFloat(mol.get_tpsa()) || null
      };

      console.log(`RDKit properties for ligand ${ligand.id}:`, properties);
      mol.delete();
    } catch (propError) {
      console.error('RDKit property calculation failed:', propError.message);
      throw new Error(`Property calculation failed: ${propError.message}`);
    }

    // If only calculating properties, return early
    if (preparation_settings.calculate_properties_only) {
      parentPort.postMessage({
        status: 'success',
        properties,
        warnings: ''
      });
      return;
    }

    // Write SMILES to input file for OpenBabel preparation
    await fs.writeFile(inputFile, ligand.smiles_string);

    // Step: Prepare ligand using OpenBabel
    let command = `obabel ${inputFile} -O ${prepOutputFile}`;
    if (preparation_settings.remove_water) {
      command += ' --delete="water"';
    }
    if (preparation_settings.assign_charges) {
      command += ' --partialcharge gasteiger';
      if (preparation_settings.ph) {
        command += ` -p ${preparation_settings.ph}`;
      } else {
        command += ' -h';
      }
    } else if (preparation_settings.add_hydrogens) {
      command += ' -h';
    }
    if (preparation_settings.optimize_geometry) {
      command += ' --gen3d --ff MMFF94';
    }
    if (preparation_settings.output_format === 'PDBQT') {
      command += ' -f';
    }

    console.log('Executing OpenBabel command for preparation:', command);

    let prepOutput;
    try {
      prepOutput = execSync(command, { encoding: 'utf-8', timeout: 120000 });
    } catch (prepError) {
      console.warn('Initial preparation failed:', prepError.message);
      if (prepError.message.includes('Rigid fragment')) {
        console.log('Retrying preparation without 3D geometry generation');
        command = command.replace(' --gen3d --ff MMFF94', '');
        prepOutput = execSync(command, { encoding: 'utf-8', timeout: 120000 });
      } else {
        throw prepError;
      }
    }

    // Check if output file was created
    if (!await fs.access(prepOutputFile).then(() => true).catch(() => false)) {
      throw new Error('OpenBabel failed to create output file');
    }

    // Read output file to verify it's not empty
    const outputContent = await fs.readFile(prepOutputFile, 'utf-8');
    if (!outputContent.trim()) {
      throw new Error('OpenBabel produced empty output file');
    }

    // Move output file to final location
    const finalOutputName = `${ligand.id}_prepared.${preparation_settings.output_format?.toLowerCase() || 'pdbqt'}`;
    const finalOutputPath = path.join(filesDir, finalOutputName);
    await fs.copyFile(prepOutputFile, finalOutputPath);

    // Clean up temporary files
    await fs.unlink(inputFile).catch(() => {});
    await fs.unlink(prepOutputFile).catch(() => {});

    parentPort.postMessage({
      status: 'success',
      outputFile: finalOutputName,
      properties,
      warnings: prepOutput.includes('Warning') ? prepOutput : ''
    });

  } catch (error) {
    console.error('Ligand processing error:', error.message);

    // Clean up temporary files
    await fs.unlink(inputFile).catch(() => {});
    await fs.unlink(prepOutputFile).catch(() => {});

    parentPort.postMessage({
      status: 'error',
      error: error.message,
      properties // Return partial properties if available
    });
  }
}

run();