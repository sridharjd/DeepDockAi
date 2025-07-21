import React from 'react';
import { useDeleteDockingJob } from '@/hooks/useDocking';

const JobSummaryPanel = ({ job, onJobDeleted }) => {
  const { mutate: deleteJob, isPending } = useDeleteDockingJob();

  const handleDelete = () => {
    if (!window.confirm('Are you sure you want to delete this docking job?')) return;
    deleteJob(job.id, {
      onSuccess: () => {
        if (onJobDeleted) onJobDeleted(job.id);
      },
    });
  };

  return (
    <div className="mb-6 p-4 bg-white rounded shadow">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-xl font-bold">{job.name}</h3>
          <div className="text-gray-500 text-sm">{job.description}</div>
        </div>
        <div className="flex items-center gap-2">
          <span className={`px-2 py-1 rounded ${job.status === 'completed' ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800'}`}>
            {job.status}
          </span>
          <button
            className="ml-2 text-red-500 hover:text-red-700 disabled:opacity-50 border border-red-200 rounded px-2 py-1 text-xs"
            title="Delete job"
            disabled={isPending}
            onClick={handleDelete}
          >
            {isPending ? 'Deleting...' : '🗑️'}
          </button>
        </div>
      </div>
      <div className="mt-2 text-xs text-gray-400">
        Created: {new Date(job.created_at).toLocaleString()}
      </div>
    </div>
  );
};

export default JobSummaryPanel; 