USE moldock_pro;

-- Create jobs table if it doesn't exist
CREATE TABLE IF NOT EXISTS jobs (
    id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    job_type ENUM('docking', 'screening', 'optimization') DEFAULT 'docking',
    status ENUM('queued', 'running', 'completed', 'failed', 'cancelled') DEFAULT 'queued',
    progress INT DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
    protein_id VARCHAR(36),
    ligand_id VARCHAR(36),
    docking_settings JSON,
    result_file_path TEXT,
    result_file_url TEXT,
    binding_affinity DECIMAL(8,3),
    error_message TEXT,
    started_at TIMESTAMP NULL,
    completed_at TIMESTAMP NULL,
    created_by VARCHAR(36),
    organization_id VARCHAR(36),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (protein_id) REFERENCES proteins(id) ON DELETE SET NULL,
    FOREIGN KEY (ligand_id) REFERENCES ligands(id) ON DELETE SET NULL,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL,
    INDEX idx_created_by (created_by),
    INDEX idx_organization (organization_id),
    INDEX idx_status (status),
    INDEX idx_protein (protein_id),
    INDEX idx_ligand (ligand_id),
    INDEX idx_created_at (created_at)
);

-- Create job_results table if it doesn't exist
CREATE TABLE IF NOT EXISTS job_results (
    id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
    job_id VARCHAR(36) NOT NULL,
    pose_rank INT,
    binding_affinity DECIMAL(8,3),
    rmsd DECIMAL(8,3),
    ligand_efficiency DECIMAL(8,3),
    interaction_data JSON,
    pose_file_path TEXT,
    pose_file_url TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE,
    INDEX idx_job_id (job_id),
    INDEX idx_affinity (binding_affinity)
); 