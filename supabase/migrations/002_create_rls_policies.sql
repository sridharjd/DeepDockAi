
-- Enable Row Level Security on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proteins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ligands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can view their own profile" ON public.profiles
    FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update their own profile" ON public.profiles
    FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can view profiles in their organizations" ON public.profiles
    FOR SELECT USING (
        id IN (
            SELECT om.user_id FROM public.organization_members om
            WHERE om.organization_id IN (
                SELECT om2.organization_id FROM public.organization_members om2
                WHERE om2.user_id = auth.uid()
            )
        )
    );

-- Organizations policies
CREATE POLICY "Users can view their organizations" ON public.organizations
    FOR SELECT USING (
        id IN (
            SELECT organization_id FROM public.organization_members
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Organization admins can update organizations" ON public.organizations
    FOR UPDATE USING (
        id IN (
            SELECT organization_id FROM public.organization_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    );

CREATE POLICY "Users can create organizations" ON public.organizations
    FOR INSERT WITH CHECK (created_by = auth.uid());

-- Organization members policies
CREATE POLICY "Users can view organization members" ON public.organization_members
    FOR SELECT USING (
        organization_id IN (
            SELECT organization_id FROM public.organization_members
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Organization admins can manage members" ON public.organization_members
    FOR ALL USING (
        organization_id IN (
            SELECT organization_id FROM public.organization_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    );

-- Proteins policies
CREATE POLICY "Users can view their own proteins" ON public.proteins
    FOR SELECT USING (created_by = auth.uid());

CREATE POLICY "Users can view organization proteins" ON public.proteins
    FOR SELECT USING (
        organization_id IN (
            SELECT organization_id FROM public.organization_members
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Users can create proteins" ON public.proteins
    FOR INSERT WITH CHECK (created_by = auth.uid());

CREATE POLICY "Users can update their own proteins" ON public.proteins
    FOR UPDATE USING (created_by = auth.uid());

CREATE POLICY "Organization admins can update proteins" ON public.proteins
    FOR UPDATE USING (
        organization_id IN (
            SELECT organization_id FROM public.organization_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    );

-- Ligands policies (similar to proteins)
CREATE POLICY "Users can view their own ligands" ON public.ligands
    FOR SELECT USING (created_by = auth.uid());

CREATE POLICY "Users can view organization ligands" ON public.ligands
    FOR SELECT USING (
        organization_id IN (
            SELECT organization_id FROM public.organization_members
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Users can create ligands" ON public.ligands
    FOR INSERT WITH CHECK (created_by = auth.uid());

CREATE POLICY "Users can update their own ligands" ON public.ligands
    FOR UPDATE USING (created_by = auth.uid());

CREATE POLICY "Organization admins can update ligands" ON public.ligands
    FOR UPDATE USING (
        organization_id IN (
            SELECT organization_id FROM public.organization_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    );

-- Jobs policies
CREATE POLICY "Users can view their own jobs" ON public.jobs
    FOR SELECT USING (created_by = auth.uid());

CREATE POLICY "Users can view organization jobs" ON public.jobs
    FOR SELECT USING (
        organization_id IN (
            SELECT organization_id FROM public.organization_members
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Users can create jobs" ON public.jobs
    FOR INSERT WITH CHECK (created_by = auth.uid());

CREATE POLICY "Users can update their own jobs" ON public.jobs
    FOR UPDATE USING (created_by = auth.uid());

-- Job results policies
CREATE POLICY "Users can view job results" ON public.job_results
    FOR SELECT USING (
        job_id IN (
            SELECT id FROM public.jobs
            WHERE created_by = auth.uid() OR organization_id IN (
                SELECT organization_id FROM public.organization_members
                WHERE user_id = auth.uid()
            )
        )
    );

-- API keys policies
CREATE POLICY "Users can view their own API keys" ON public.api_keys
    FOR SELECT USING (created_by = auth.uid());

CREATE POLICY "Users can view organization API keys" ON public.api_keys
    FOR SELECT USING (
        organization_id IN (
            SELECT organization_id FROM public.organization_members
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Organization admins can manage API keys" ON public.api_keys
    FOR ALL USING (
        organization_id IN (
            SELECT organization_id FROM public.organization_members
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        )
    );

CREATE POLICY "Users can create personal API keys" ON public.api_keys
    FOR INSERT WITH CHECK (created_by = auth.uid() AND organization_id IS NULL);
