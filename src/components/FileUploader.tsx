
import React, { useState, useCallback } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Upload, FileText, X } from 'lucide-react';

interface FileUploaderProps {
  acceptedTypes: string;
  title: string;
  description: string;
  onFileUpload: (file: File) => void;
  disabled?: boolean;
}

const FileUploader: React.FC<FileUploaderProps> = ({ 
  acceptedTypes, 
  title, 
  description, 
  onFileUpload 
}) => {
  const [dragActive, setDragActive] = useState(false);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      setUploadedFile(file);
      onFileUpload?.(file);
    }
  }, [onFileUpload]);

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setUploadedFile(file);
      onFileUpload?.(file);
    }
  }, [onFileUpload]);

  const removeFile = () => {
    setUploadedFile(null);
  };

  return (
    <Card className="border-2 border-dashed border-slate-300 hover:border-blue-400 transition-colors">
      <CardContent className="p-6">
        {uploadedFile ? (
          <div className="flex items-center justify-between p-4 bg-green-50 rounded-lg border border-green-200">
            <div className="flex items-center space-x-3">
              <FileText className="h-8 w-8 text-green-600" />
              <div>
                <p className="font-medium text-green-800">{uploadedFile.name}</p>
                <p className="text-sm text-green-600">
                  {(uploadedFile.size / 1024).toFixed(1)} KB
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={removeFile}
              className="text-red-500 hover:text-red-700 hover:bg-red-50"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <div
            className={`text-center p-8 rounded-lg transition-colors ${
              dragActive 
                ? 'bg-blue-50 border-blue-300' 
                : 'bg-slate-50 hover:bg-slate-100'
            }`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
          >
            <Upload className={`h-12 w-12 mx-auto mb-4 ${
              dragActive ? 'text-blue-500' : 'text-slate-400'
            }`} />
            <h3 className="text-lg font-semibold text-slate-700 mb-2">{title}</h3>
            <p className="text-slate-500 mb-4">{description}</p>
            <div className="space-y-2">
              <Button variant="outline" className="relative">
                <input
                  type="file"
                  accept={acceptedTypes}
                  onChange={handleFileInput}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                Choose File
              </Button>
              <p className="text-sm text-slate-400">
                Supported formats: {acceptedTypes.replace(/\./g, '').toUpperCase()}
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default FileUploader;
