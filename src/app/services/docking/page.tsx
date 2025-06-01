import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import DockingSelection from '@/components/DockingSelection';
import DockingControls from '@/components/DockingControls';

export default function DockingPage() {
  return (
    <div className="container mx-auto py-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Molecular Docking</h1>
      </div>

      {/* Selection Tables */}
      <DockingSelection />

      {/* Docking Controls */}
      <Card>
        <CardHeader>
          <CardTitle>Docking Parameters</CardTitle>
        </CardHeader>
        <CardContent>
          <DockingControls />
        </CardContent>
      </Card>
    </div>
  );
} 