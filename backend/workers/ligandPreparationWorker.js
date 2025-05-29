
const { parentPort, workerData } = require('worker_threads');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const { ligand, preparation_settings } = workerData;

try {
  const workDir = path.join(__dirname, '../temp');
  if (!fs.existsSync(workDir)) {
    fs.mkdirSync(workDir, { recursive: true });
  }

  const inputId = uuidv4();
  const inputFile = path.join(workDir, `input_${inputId}.smi`);
  const outputFile = path.join(workDir, `output_${inputId}.${preparation_settings.output_format?.toLowerCase() || 'pdbqt'}`);

  // Write SMILES to input file
  if (ligand.smiles_string) {
    fs.writeFileSync(inputFile, ligand.smiles_string);
  } else {
    throw new Error('No SMILES string available for ligand preparation');
  }

  // Build OpenBabel command
  let command = `obabel ${inputFile} -O ${outputFile}`;

  // Apply preparation settings
  if (preparation_settings.remove_water) {
    command += ' --delete="water"';
  }

  if (preparation_settings.add_hydrogens) {
    command += ' -h';
  }

  if (preparation_settings.assign_charges) {
    command += ` --partialcharge gasteiger`;
    if (preparation_settings.ph) {
      command += ` -p ${preparation_settings.ph}`;
    }
  }

  if (preparation_settings.optimize_geometry) {
    command += ' --gen3d --ff MMFF94';
  }

  // Set output format specific options
  if (preparation_settings.output_format === 'PDBQT') {
    command += ' -f';  // Add hydrogens if not already added
  }

  console.log('Executing OpenBabel command:', command);

  // Execute the command
  const output = execSync(command, { 
    encoding: 'utf-8',
    timeout: 120000 // 2 minute timeout
  });

  // Check if output file was created
  if (!fs.existsSync(outputFile)) {
    throw new Error('OpenBabel failed to create output file');
  }

  // Read the output file to verify it's not empty
  const outputContent = fs.readFileSync(outputFile, 'utf-8');
  if (!outputContent.trim()) {
    throw new Error('OpenBabel produced empty output file');
  }

  // Move output file to final location
  const finalOutputName = `${ligand.id}_prepared.${preparation_settings.output_format?.toLowerCase() || 'pdbqt'}`;
  const finalOutputPath = path.join(__dirname, '../files', finalOutputName);
  
  // Ensure files directory exists
  const filesDir = path.join(__dirname, '../files');
  if (!fs.existsSync(filesDir)) {
    fs.mkdirSync(filesDir, { recursive: true });
  }

  fs.copyFileSync(outputFile, finalOutputPath);

  // Clean up temporary files
  try {
    fs.unlinkSync(inputFile);
    fs.unlinkSync(outputFile);
  } catch (cleanupError) {
    console.warn('Failed to cleanup temporary files:', cleanupError.message);
  }

  parentPort.postMessage({ 
    status: 'success', 
    outputFile: finalOutputName,
    warnings: output
  });

} catch (error) {
  console.error('Ligand preparation error:', error.message);
  
  // Clean up any temporary files
  try {
    const workDir = path.join(__dirname, '../temp');
    if (fs.existsSync(workDir)) {
      const files = fs.readdirSync(workDir);
      files.forEach(file => {
        if (file.includes(inputId || '')) {
          fs.unlinkSync(path.join(workDir, file));
        }
      });
    }
  } catch (cleanupError) {
    console.warn('Failed to cleanup after error:', cleanupError.message);
  }

  parentPort.postMessage({ 
    status: 'error', 
    error: error.message 
  });
}
