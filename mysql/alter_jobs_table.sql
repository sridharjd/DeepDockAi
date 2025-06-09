USE moldock_pro;

-- Add binding_affinity column if it doesn't exist
ALTER TABLE jobs
ADD COLUMN binding_affinity DECIMAL(8,3) NULL AFTER docking_settings;

-- Add missing columns to jobs table
ALTER TABLE jobs
ADD COLUMN IF NOT EXISTS result_file_path TEXT AFTER docking_settings,
ADD COLUMN IF NOT EXISTS result_file_url TEXT AFTER result_file_path,
ADD COLUMN IF NOT EXISTS error_message TEXT AFTER binding_affinity,
ADD COLUMN IF NOT EXISTS started_at TIMESTAMP NULL AFTER error_message,
ADD COLUMN IF NOT EXISTS completed_at TIMESTAMP NULL AFTER started_at; 