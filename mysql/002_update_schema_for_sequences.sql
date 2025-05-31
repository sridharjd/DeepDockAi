
-- Update proteins table to store sequences instead of files
ALTER TABLE proteins 
DROP COLUMN structure_file_path,
DROP COLUMN structure_file_url,
ADD COLUMN sequence TEXT,
ADD COLUMN prepared_sequence TEXT,
ADD COLUMN grid_settings JSON,
ADD COLUMN selected BOOLEAN DEFAULT FALSE;

-- Update ligands table to store prepared SMILES and selection state
ALTER TABLE ligands 
DROP COLUMN structure_file_path,
DROP COLUMN structure_file_url,
ADD COLUMN prepared_smiles TEXT,
ADD COLUMN selected BOOLEAN DEFAULT FALSE;

-- Add indexes for better performance
CREATE INDEX idx_proteins_selected ON proteins(selected);
CREATE INDEX idx_ligands_selected ON ligands(selected);
CREATE INDEX idx_proteins_grid ON proteins(grid_settings(255));
