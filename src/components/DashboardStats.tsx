
import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { FileText, Atom, Dna, Search } from 'lucide-react';

const DashboardStats = () => {
  const stats = [
    {
      title: 'Total Ligands',
      value: '1,247',
      change: '+12%',
      icon: Atom,
      color: 'blue',
    },
    {
      title: 'Proteins Processed',
      value: '89',
      change: '+8%',
      icon: Dna,
      color: 'teal',
    },
    {
      title: 'Active Jobs',
      value: '23',
      change: '+5%',
      icon: Search,
      color: 'purple',
    },
    {
      title: 'Datasets',
      value: '156',
      change: '+18%',
      icon: FileText,
      color: 'green',
    },
  ];

  const getColorClasses = (color: string) => {
    const colors = {
      blue: 'bg-blue-50 text-blue-600 border-blue-200',
      teal: 'bg-teal-50 text-teal-600 border-teal-200',
      purple: 'bg-purple-50 text-purple-600 border-purple-200',
      green: 'bg-green-50 text-green-600 border-green-200',
    };
    return colors[color as keyof typeof colors];
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
      {stats.map((stat, index) => (
        <Card key={index} className="border-0 bg-white/60 backdrop-blur-sm hover:bg-white/80 transition-all duration-200">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-600">{stat.title}</p>
                <p className="text-2xl font-bold text-slate-900">{stat.value}</p>
                <p className="text-sm text-green-600">{stat.change} from last month</p>
              </div>
              <div className={`p-3 rounded-lg border ${getColorClasses(stat.color)}`}>
                <stat.icon className="h-6 w-6" />
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};

export default DashboardStats;
