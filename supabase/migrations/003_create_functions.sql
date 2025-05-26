
-- Function to automatically create a profile when a user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, email, full_name)
    VALUES (NEW.id, NEW.email, NEW.raw_user_meta_data->>'full_name');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to call the function when a new user is created
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Function to get user's organizations
CREATE OR REPLACE FUNCTION public.get_user_organizations(user_uuid UUID)
RETURNS TABLE (
    organization_id UUID,
    organization_name TEXT,
    user_role TEXT,
    joined_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        o.id,
        o.name,
        om.role,
        om.joined_at
    FROM public.organizations o
    JOIN public.organization_members om ON o.id = om.organization_id
    WHERE om.user_id = user_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to calculate job statistics
CREATE OR REPLACE FUNCTION public.get_job_stats(user_uuid UUID DEFAULT NULL, org_uuid UUID DEFAULT NULL)
RETURNS TABLE (
    total_jobs BIGINT,
    completed_jobs BIGINT,
    running_jobs BIGINT,
    failed_jobs BIGINT,
    avg_binding_affinity NUMERIC
) AS $$
DECLARE
    job_filter TEXT;
BEGIN
    -- Build dynamic filter based on parameters
    IF user_uuid IS NOT NULL THEN
        job_filter := 'WHERE created_by = $1';
    ELSIF org_uuid IS NOT NULL THEN
        job_filter := 'WHERE organization_id = $1';
    ELSE
        job_filter := 'WHERE created_by = auth.uid()';
    END IF;

    -- Execute dynamic query
    RETURN QUERY EXECUTE format('
        SELECT 
            COUNT(*)::BIGINT as total_jobs,
            COUNT(CASE WHEN status = ''completed'' THEN 1 END)::BIGINT as completed_jobs,
            COUNT(CASE WHEN status = ''running'' THEN 1 END)::BIGINT as running_jobs,
            COUNT(CASE WHEN status = ''failed'' THEN 1 END)::BIGINT as failed_jobs,
            AVG(binding_affinity) as avg_binding_affinity
        FROM public.jobs %s
    ', job_filter)
    USING COALESCE(user_uuid, org_uuid, auth.uid());
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update job progress
CREATE OR REPLACE FUNCTION public.update_job_progress(
    job_uuid UUID,
    new_progress INTEGER,
    new_status TEXT DEFAULT NULL
)
RETURNS BOOLEAN AS $$
DECLARE
    job_exists BOOLEAN;
BEGIN
    -- Check if job exists and user has permission
    SELECT EXISTS(
        SELECT 1 FROM public.jobs 
        WHERE id = job_uuid 
        AND (created_by = auth.uid() OR organization_id IN (
            SELECT organization_id FROM public.organization_members 
            WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
        ))
    ) INTO job_exists;

    IF NOT job_exists THEN
        RETURN FALSE;
    END IF;

    -- Update the job
    UPDATE public.jobs 
    SET 
        progress = new_progress,
        status = COALESCE(new_status, status),
        started_at = CASE WHEN new_status = 'running' AND started_at IS NULL THEN NOW() ELSE started_at END,
        completed_at = CASE WHEN new_status IN ('completed', 'failed') THEN NOW() ELSE completed_at END,
        updated_at = NOW()
    WHERE id = job_uuid;

    RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
