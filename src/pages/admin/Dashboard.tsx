
import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Users, Server, Database, Activity, Settings, AlertTriangle } from 'lucide-react';

const AdminDashboard = () => {
  const systemStats = [
    {
      title: 'Active Users',
      value: '2,847',
      change: '+12%',
      icon: Users,
      color: 'blue',
    },
    {
      title: 'Server Load',
      value: '67%',
      change: '+3%',
      icon: Server,
      color: 'orange',
    },
    {
      title: 'Database Size',
      value: '1.2 TB',
      change: '+5%',
      icon: Database,
      color: 'green',
    },
    {
      title: 'Active Jobs',
      value: '156',
      change: '-8%',
      icon: Activity,
      color: 'purple',
    },
  ];

  const recentAlerts = [
    { type: 'warning', message: 'High memory usage on server-02', time: '5 minutes ago' },
    { type: 'info', message: 'Scheduled maintenance completed', time: '2 hours ago' },
    { type: 'error', message: 'Database connection timeout', time: '4 hours ago' },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-teal-50">
      <div className="container mx-auto px-6 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="bg-gradient-to-br from-red-600 to-orange-600 p-3 rounded-xl">
                <Settings className="h-8 w-8 text-white" />
              </div>
              <div>
                <h1 className="text-3xl font-bold bg-gradient-to-r from-red-600 to-orange-600 bg-clip-text text-transparent">
                  Admin Dashboard
                </h1>
                <p className="text-slate-600">System monitoring and management</p>
              </div>
            </div>
            <Badge variant="secondary" className="bg-red-100 text-red-700">
              Administrator
            </Badge>
          </div>
        </div>

        {/* System Stats */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {systemStats.map((stat, index) => (
            <Card key={index} className="border-0 bg-white/60 backdrop-blur-sm">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-600">{stat.title}</p>
                    <p className="text-2xl font-bold text-slate-900">{stat.value}</p>
                    <p className={`text-sm ${stat.change.startsWith('+') ? 'text-green-600' : 'text-red-600'}`}>
                      {stat.change} from last hour
                    </p>
                  </div>
                  <div className={`p-3 rounded-lg bg-${stat.color}-100`}>
                    <stat.icon className={`h-6 w-6 text-${stat.color}-600`} />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Recent Alerts */}
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center">
                <AlertTriangle className="h-5 w-5 mr-2 text-orange-600" />
                Recent Alerts
              </CardTitle>
              <CardDescription>
                System notifications and warnings
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {recentAlerts.map((alert, index) => (
                  <div key={index} className="flex items-start space-x-3 p-3 rounded-lg bg-slate-50">
                    <div className={`w-3 h-3 rounded-full mt-1.5 ${
                      alert.type === 'error' ? 'bg-red-500' :
                      alert.type === 'warning' ? 'bg-orange-500' : 'bg-blue-500'
                    }`} />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-slate-800">{alert.message}</p>
                      <p className="text-xs text-slate-500">{alert.time}</p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Quick Actions */}
          <Card className="border-0 bg-white/60 backdrop-blur-sm">
            <CardHeader>
              <CardTitle>Quick Actions</CardTitle>
              <CardDescription>
                Common administrative tasks
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-3">
                <Button variant="outline" className="h-auto py-4 flex flex-col">
                  <Users className="h-6 w-6 mb-2 text-blue-600" />
                  <span className="text-sm">Manage Users</span>
                </Button>
                <Button variant="outline" className="h-auto py-4 flex flex-col">
                  <Server className="h-6 w-6 mb-2 text-green-600" />
                  <span className="text-sm">Server Status</span>
                </Button>
                <Button variant="outline" className="h-auto py-4 flex flex-col">
                  <Database className="h-6 w-6 mb-2 text-purple-600" />
                  <span className="text-sm">Database</span>
                </Button>
                <Button variant="outline" className="h-auto py-4 flex flex-col">
                  <Settings className="h-6 w-6 mb-2 text-orange-600" />
                  <span className="text-sm">System Config</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
