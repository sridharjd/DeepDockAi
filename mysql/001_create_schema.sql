-- Create database if it doesn't exist
CREATE DATABASE IF NOT EXISTS moldock_pro;
USE moldock_pro;

-- Create users table (replaces Supabase auth.users)
CREATE TABLE users (
    id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255),
    avatar_url TEXT,
    email_verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Create user sessions table
CREATE TABLE user_sessions (
    id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
    user_id VARCHAR(36) NOT NULL,
    token VARCHAR(255) UNIQUE NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_token (token),
    INDEX idx_user_id (user_id),
    INDEX idx_expires_at (expires_at)
);

-- Create profiles table (extends users)
CREATE TABLE profiles (
    id VARCHAR(36) PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    full_name VARCHAR(255),
    avatar_url TEXT,
    organization_role ENUM('admin', 'member', 'viewer') DEFAULT 'member',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (id) REFERENCES users(id) ON DELETE CASCADE
);

-- Create organizations table
CREATE TABLE organizations (
    id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    settings JSON,
    created_by VARCHAR(36),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

-- Create organization_members table
CREATE TABLE organization_members (
    id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
    organization_id VARCHAR(36) NOT NULL,
    user_id VARCHAR(36) NOT NULL,
    role ENUM('owner', 'admin', 'member', 'viewer') DEFAULT 'member',
    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_org_user (organization_id, user_id),
    FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Create proteins table
CREATE TABLE proteins (
    id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
    name VARCHAR(255) NOT NULL,
    pdb_id VARCHAR(255),
    uniprot_id VARCHAR(255),
    sequence TEXT,
    prepared_sequence TEXT,
    preparation_status ENUM('pending', 'processing', 'completed', 'failed') DEFAULT 'pending',
    preparation_settings JSON,
    prepared_pdb_path VARCHAR(255),
    prepared_pdbqt_path VARCHAR(255),
    pockets JSON,
    p2rank_output_path VARCHAR(255),
    p2rank_status VARCHAR(50),
    p2rank_error_message TEXT,
    p2rank_completed_at TIMESTAMP,
    p2rank_settings JSON,
    p2rank_pocket_count INT,
    p2rank_mean_score DECIMAL(8,3),
    pocket_ids JSON,
    selected BOOLEAN DEFAULT FALSE,
    created_by VARCHAR(36),
    organization_id VARCHAR(36),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL,
    INDEX idx_created_by (created_by),
    INDEX idx_organization (organization_id),
    INDEX idx_status (preparation_status)
);

-- Add new columns for prepared file paths
ALTER TABLE proteins
ADD COLUMN prepared_pdb_path VARCHAR(255) AFTER structure_file_url,
ADD COLUMN prepared_pdbqt_path VARCHAR(255) AFTER prepared_pdb_path,
ADD COLUMN preparation_settings JSON AFTER prepared_pdbqt_path;

-- Create ligands table with TPSA column
CREATE TABLE ligands (
    id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
    name VARCHAR(255) NOT NULL,
    pubchem_id VARCHAR(255),
    smiles_string TEXT,
    structure_file_path TEXT,
    structure_file_url TEXT,
    molecular_weight DECIMAL(10,3),
    logp DECIMAL(5,2),
    hbd INT,
    hba INT,
    rotatable_bonds INT,
    tpsa DECIMAL(8,3),
    lipinski_compliant BOOLEAN DEFAULT FALSE,
    preparation_status ENUM('pending', 'processing', 'completed', 'failed') DEFAULT 'pending',
    preparation_settings JSON,
    created_by VARCHAR(36),
    organization_id VARCHAR(36),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL,
    INDEX idx_created_by (created_by),
    INDEX idx_organization (organization_id),
    INDEX idx_status (preparation_status),
    INDEX idx_pubchem (pubchem_id)
);

-- Create jobs table
CREATE TABLE jobs (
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

-- Create job_results table
CREATE TABLE job_results (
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

-- Create api_keys table
CREATE TABLE api_keys (
    id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
    service_name ENUM('pubchem', 'rcsb_pdb', 'chembl', 'uniprot') NOT NULL,
    key_name VARCHAR(255) NOT NULL,
    encrypted_key TEXT NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    last_used_at TIMESTAMP NULL,
    expires_at TIMESTAMP NULL,
    created_by VARCHAR(36),
    organization_id VARCHAR(36),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY unique_org_service_key (organization_id, service_name, key_name),
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL
);
