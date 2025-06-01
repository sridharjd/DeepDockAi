
-- Create docking_results table to store docking job results
CREATE TABLE IF NOT EXISTS docking_results (
  id VARCHAR(36) PRIMARY KEY,
  protein_id VARCHAR(36) NOT NULL,
  ligand_id VARCHAR(36) NOT NULL,
  status ENUM('running', 'completed', 'failed') NOT NULL DEFAULT 'running',
  progress INT DEFAULT 0,
  binding_affinity DECIMAL(8,3) NULL,
  output_pdbqt LONGTEXT NULL,
  pose_data JSON NULL,
  docking_settings JSON NULL,
  error_message TEXT NULL,
  created_by VARCHAR(36) NOT NULL,
  completed_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_protein_id (protein_id),
  INDEX idx_ligand_id (ligand_id),
  INDEX idx_created_by (created_by),
  INDEX idx_status (status),
  INDEX idx_binding_affinity (binding_affinity),
  FOREIGN KEY (protein_id) REFERENCES proteins(id) ON DELETE CASCADE,
  FOREIGN KEY (ligand_id) REFERENCES ligands(id) ON DELETE CASCADE
);
