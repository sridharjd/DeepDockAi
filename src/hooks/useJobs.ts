
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { db } from '@/lib/mysql';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';

export interface Job {
  id: string;
  name: string;
  description?: string;
  job_type: 'docking' | 'screening' | 'optimization';
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  protein_id?: string;
  ligand_id?: string;
  docking_settings: any;
  result_file_path?: string;
  result_file_url?: string;
  binding_affinity?: number;
  error_message?: string;
  started_at?: string;
  completed_at?: string;
  created_by: string;
  organization_id?: string;
  created_at: string;
  updated_at: string;
}

export const useJobs = () => {
  const { user } = useAuth();
  
  return useQuery({
    queryKey: ['jobs', user?.id],
    queryFn: async () => {
      if (!user) throw new Error('User not authenticated');
      
      const connection = await db.getConnection();
      try {
        const [rows] = await connection.execute(`
          SELECT j.*, p.name as protein_name, l.name as ligand_name
          FROM jobs j
          LEFT JOIN proteins p ON j.protein_id = p.id
          LEFT JOIN ligands l ON j.ligand_id = l.id
          WHERE j.created_by = ? OR j.organization_id IN (
            SELECT organization_id FROM organization_members WHERE user_id = ?
          )
          ORDER BY j.created_at DESC
        `, [user.id, user.id]);
        
        return rows as Job[];
      } finally {
        connection.release();
      }
    },
    enabled: !!user,
  });
};

export const useCreateJob = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  
  return useMutation({
    mutationFn: async (job: Omit<Job, 'id' | 'created_by' | 'created_at' | 'updated_at' | 'status' | 'progress'>) => {
      if (!user) throw new Error('User not authenticated');
      
      const connection = await db.getConnection();
      try {
        const jobId = crypto.randomUUID();
        await connection.execute(`
          INSERT INTO jobs (
            id, name, description, job_type, status, progress, protein_id, ligand_id,
            docking_settings, created_by, organization_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          jobId,
          job.name,
          job.description,
          job.job_type,
          'queued',
          0,
          job.protein_id,
          job.ligand_id,
          JSON.stringify(job.docking_settings),
          user.id,
          job.organization_id
        ]);
        
        const [rows] = await connection.execute(
          'SELECT * FROM jobs WHERE id = ?',
          [jobId]
        );
        
        return (rows as any[])[0] as Job;
      } finally {
        connection.release();
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      toast({
        title: "Success",
        description: "Job created successfully",
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.message || "Failed to create job",
      });
    },
  });
};

export const useUpdateJobProgress = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ jobId, progress, status }: { jobId: string; progress: number; status?: string }) => {
      const connection = await db.getConnection();
      try {
        const updates: string[] = ['progress = ?'];
        const values: any[] = [progress];
        
        if (status) {
          updates.push('status = ?');
          values.push(status);
          
          if (status === 'running') {
            updates.push('started_at = CURRENT_TIMESTAMP');
          } else if (status === 'completed' || status === 'failed') {
            updates.push('completed_at = CURRENT_TIMESTAMP');
          }
        }
        
        values.push(jobId);
        
        await connection.execute(
          `UPDATE jobs SET ${updates.join(', ')} WHERE id = ?`,
          values
        );
        
        return true;
      } finally {
        connection.release();
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
  });
};
