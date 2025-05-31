
-- Update proteins table to store sequences instead of files
ALTER TABLE proteins 
DROP COLUMN IF EXISTS structure_file_path,
DROP COLUMN IF EXISTS structure_file_url,
ADD COLUMN IF NOT EXISTS sequence TEXT,
ADD COLUMN IF NOT EXISTS prepared_sequence TEXT,
ADD COLUMN IF NOT EXISTS grid_settings JSON,
ADD COLUMN IF NOT EXISTS selected BOOLEAN DEFAULT FALSE;

-- Update ligands table to store prepared SMILES and selection state
ALTER TABLE ligands 
DROP COLUMN IF EXISTS structure_file_path,
DROP COLUMN IF EXISTS structure_file_url,
ADD COLUMN IF NOT EXISTS prepared_smiles TEXT,
ADD COLUMN IF NOT EXISTS selected BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS molecular_formula VARCHAR(255),
ADD COLUMN IF NOT EXISTS description TEXT;

-- Add indexes for better performance
CREATE INDEX IF NOT EXISTS idx_proteins_selected ON proteins(selected);
CREATE INDEX IF NOT EXISTS idx_ligands_selected ON ligands(selected);
CREATE INDEX IF NOT EXISTS idx_proteins_grid ON proteins((CAST(grid_settings AS CHAR(255))));

-- Update existing records to have default values
UPDATE proteins SET selected = FALSE WHERE selected IS NULL;
UPDATE ligands SET selected = FALSE WHERE selected IS NULL;
UPDATE proteins SET grid_settings = '{}' WHERE grid_settings IS NULL;
UPDATE ligands SET preparation_settings = '{}' WHERE preparation_settings IS NULL;
