
-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create profiles table (extends Supabase auth.users)
CREATE TABLE public.profiles (
    id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT,
    avatar_url TEXT,
    organization_role TEXT DEFAULT 'member' CHECK (organization_role IN ('admin', 'member', 'viewer')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create organizations table
CREATE TABLE public.organizations (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    settings JSONB DEFAULT '{}',
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create organization_members table (many-to-many)
CREATE TABLE public.organization_members (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    role TEXT DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
    joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(organization_id, user_id)
);

-- Create proteins table
CREATE TABLE public.proteins (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    name TEXT NOT NULL,
    pdb_id TEXT,
    description TEXT,
    structure_file_path TEXT,
    structure_file_url TEXT,
    preparation_status TEXT DEFAULT 'pending' CHECK (preparation_status IN ('pending', 'processing', 'completed', 'failed')),
    preparation_settings JSONB DEFAULT '{}',
    molecular_weight DECIMAL,
    chain_count INTEGER,
    residue_count INTEGER,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create ligands table
CREATE TABLE public.ligands (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    name TEXT NOT NULL,
    pubchem_id TEXT,
    smiles_string TEXT,
    structure_file_path TEXT,
    structure_file_url TEXT,
    molecular_weight DECIMAL,
    logp DECIMAL,
    hbd INTEGER, -- Hydrogen bond donors
    hba INTEGER, -- Hydrogen bond acceptors
    rotatable_bonds INTEGER,
    lipinski_compliant BOOLEAN DEFAULT false,
    preparation_status TEXT DEFAULT 'pending' CHECK (preparation_status IN ('pending', 'processing', 'completed', 'failed')),
    preparation_settings JSONB DEFAULT '{}',
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create jobs table
CREATE TABLE public.jobs (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    job_type TEXT DEFAULT 'docking' CHECK (job_type IN ('docking', 'screening', 'optimization')),
    status TEXT DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed', 'cancelled')),
    progress INTEGER DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
    protein_id UUID REFERENCES public.proteins(id) ON DELETE SET NULL,
    ligand_id UUID REFERENCES public.ligands(id) ON DELETE SET NULL,
    docking_settings JSONB DEFAULT '{}',
    result_file_path TEXT,
    result_file_url TEXT,
    binding_affinity DECIMAL,
    error_message TEXT,
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create job_results table for detailed results
CREATE TABLE public.job_results (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    job_id UUID REFERENCES public.jobs(id) ON DELETE CASCADE,
    pose_rank INTEGER,
    binding_affinity DECIMAL,
    rmsd DECIMAL,
    ligand_efficiency DECIMAL,
    interaction_data JSONB,
    pose_file_path TEXT,
    pose_file_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create api_keys table for external service credentials
CREATE TABLE public.api_keys (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    service_name TEXT NOT NULL CHECK (service_name IN ('pubchem', 'rcsb_pdb', 'chembl', 'uniprot')),
    key_name TEXT NOT NULL,
    encrypted_key TEXT NOT NULL,
    is_active BOOLEAN DEFAULT true,
    last_used_at TIMESTAMP WITH TIME ZONE,
    expires_at TIMESTAMP WITH TIME ZONE,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(organization_id, service_name, key_name)
);

-- Create indexes for better performance
CREATE INDEX idx_proteins_created_by ON public.proteins(created_by);
CREATE INDEX idx_proteins_organization ON public.proteins(organization_id);
CREATE INDEX idx_proteins_status ON public.proteins(preparation_status);

CREATE INDEX idx_ligands_created_by ON public.ligands(created_by);
CREATE INDEX idx_ligands_organization ON public.ligands(organization_id);
CREATE INDEX idx_ligands_status ON public.ligands(preparation_status);
CREATE INDEX idx_ligands_pubchem ON public.ligands(pubchem_id) WHERE pubchem_id IS NOT NULL;

CREATE INDEX idx_jobs_created_by ON public.jobs(created_by);
CREATE INDEX idx_jobs_organization ON public.jobs(organization_id);
CREATE INDEX idx_jobs_status ON public.jobs(status);
CREATE INDEX idx_jobs_protein ON public.jobs(protein_id);
CREATE INDEX idx_jobs_ligand ON public.jobs(ligand_id);
CREATE INDEX idx_jobs_created_at ON public.jobs(created_at DESC);

CREATE INDEX idx_job_results_job ON public.job_results(job_id);
CREATE INDEX idx_job_results_affinity ON public.job_results(binding_affinity DESC);

CREATE INDEX idx_organization_members_org ON public.organization_members(organization_id);
CREATE INDEX idx_organization_members_user ON public.organization_members(user_id);

-- Create updated_at triggers
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER organizations_updated_at
    BEFORE UPDATE ON public.organizations
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER proteins_updated_at
    BEFORE UPDATE ON public.proteins
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER ligands_updated_at
    BEFORE UPDATE ON public.ligands
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER jobs_updated_at
    BEFORE UPDATE ON public.jobs
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER api_keys_updated_at
    BEFORE UPDATE ON public.api_keys
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
