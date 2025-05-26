
-- Create storage buckets for file uploads
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES 
    ('protein-structures', 'protein-structures', false, 52428800, ARRAY['application/octet-stream', 'text/plain', 'chemical/x-pdb']),
    ('ligand-structures', 'ligand-structures', false, 52428800, ARRAY['application/octet-stream', 'text/plain', 'chemical/x-mdl-sdfile', 'chemical/x-mdl-molfile']),
    ('job-results', 'job-results', false, 104857600, ARRAY['application/octet-stream', 'text/plain', 'application/json', 'text/csv']);

-- Create storage policies
CREATE POLICY "Users can upload protein structures" ON storage.objects
    FOR INSERT WITH CHECK (
        bucket_id = 'protein-structures' 
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

CREATE POLICY "Users can view their protein structures" ON storage.objects
    FOR SELECT USING (
        bucket_id = 'protein-structures' 
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

CREATE POLICY "Users can upload ligand structures" ON storage.objects
    FOR INSERT WITH CHECK (
        bucket_id = 'ligand-structures' 
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

CREATE POLICY "Users can view their ligand structures" ON storage.objects
    FOR SELECT USING (
        bucket_id = 'ligand-structures' 
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

CREATE POLICY "Users can upload job results" ON storage.objects
    FOR INSERT WITH CHECK (
        bucket_id = 'job-results' 
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

CREATE POLICY "Users can view their job results" ON storage.objects
    FOR SELECT USING (
        bucket_id = 'job-results' 
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

-- Organization members can access shared files
CREATE POLICY "Organization members can view shared protein structures" ON storage.objects
    FOR SELECT USING (
        bucket_id = 'protein-structures' 
        AND (storage.foldername(name))[2] IN (
            SELECT om.organization_id::text FROM public.organization_members om
            WHERE om.user_id = auth.uid()
        )
    );

CREATE POLICY "Organization members can view shared ligand structures" ON storage.objects
    FOR SELECT USING (
        bucket_id = 'ligand-structures' 
        AND (storage.foldername(name))[2] IN (
            SELECT om.organization_id::text FROM public.organization_members om
            WHERE om.user_id = auth.uid()
        )
    );

CREATE POLICY "Organization members can view shared job results" ON storage.objects
    FOR SELECT USING (
        bucket_id = 'job-results' 
        AND (storage.foldername(name))[2] IN (
            SELECT om.organization_id::text FROM public.organization_members om
            WHERE om.user_id = auth.uid()
        )
    );
