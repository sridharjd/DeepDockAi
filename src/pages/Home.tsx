
import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { 
  Dna, 
  Atom, 
  Zap, 
  Target, 
  BarChart3, 
  ArrowRight, 
  Sparkles,
  Shield,
  Cpu,
  Database
} from 'lucide-react';

const Home = () => {
  const features = [
    {
      icon: Dna,
      title: "Protein Analysis",
      description: "Advanced protein structure analysis and preparation with pocket detection",
      color: "text-blue-600",
      bgColor: "bg-blue-50"
    },
    {
      icon: Atom,
      title: "Ligand Processing",
      description: "Comprehensive ligand preparation and molecular property calculation",
      color: "text-purple-600",
      bgColor: "bg-purple-50"
    },
    {
      icon: Target,
      title: "Molecular Docking",
      description: "High-precision docking simulations with AutoDock Vina integration",
      color: "text-green-600",
      bgColor: "bg-green-50"
    },
    {
      icon: BarChart3,
      title: "Analytics Dashboard",
      description: "Comprehensive analysis and visualization of docking results",
      color: "text-orange-600",
      bgColor: "bg-orange-50"
    }
  ];

  const capabilities = [
    { icon: Shield, text: "Enterprise-grade security" },
    { icon: Cpu, text: "High-performance computing" },
    { icon: Database, text: "Cloud-based storage" },
    { icon: Sparkles, text: "AI-powered insights" }
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
      {/* Hero Section */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-blue-600/5 to-purple-600/5" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-16">
          <div className="text-center">
            <div className="flex justify-center mb-6">
              <div className="relative">
                <div className="absolute inset-0 bg-gradient-to-r from-blue-600 to-purple-600 rounded-full blur-lg opacity-20 animate-pulse" />
                <div className="relative bg-gradient-to-r from-blue-600 to-purple-600 p-4 rounded-full">
                  <Dna className="h-12 w-12 text-white" />
                </div>
              </div>
            </div>
            <h1 className="text-5xl sm:text-6xl font-bold text-gray-900 mb-6">
              <span className="bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                MolDock Pro
              </span>
            </h1>
            <p className="text-xl text-gray-600 mb-8 max-w-3xl mx-auto leading-relaxed">
              Advanced molecular docking platform for drug discovery and computational biology. 
              Accelerate your research with AI-powered protein-ligand interaction analysis.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
              <Link to="/services/proteins">
                <Button size="lg" className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white px-8 py-3 rounded-full shadow-lg hover:shadow-xl transition-all duration-300 transform hover:scale-105">
                  Start Your Research
                  <ArrowRight className="ml-2 h-5 w-5" />
                </Button>
              </Link>
              <Link to="/analytics">
                <Button variant="outline" size="lg" className="border-2 border-gray-300 hover:border-purple-600 px-8 py-3 rounded-full transition-all duration-300">
                  View Analytics
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Features Section */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="text-center mb-16">
          <Badge variant="secondary" className="mb-4 px-4 py-2 text-sm font-medium">
            Powerful Features
          </Badge>
          <h2 className="text-4xl font-bold text-gray-900 mb-4">
            Everything you need for molecular research
          </h2>
          <p className="text-xl text-gray-600 max-w-2xl mx-auto">
            From protein preparation to docking analysis, our platform provides comprehensive tools for computational drug discovery.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {features.map((feature, index) => (
            <Card key={index} className="group hover:shadow-xl transition-all duration-300 transform hover:scale-105 border-0 bg-white/60 backdrop-blur-sm">
              <CardHeader className="text-center pb-4">
                <div className={`inline-flex p-4 rounded-full ${feature.bgColor} mx-auto mb-4 group-hover:scale-110 transition-transform duration-300`}>
                  <feature.icon className={`h-8 w-8 ${feature.color}`} />
                </div>
                <CardTitle className="text-xl font-semibold text-gray-900">
                  {feature.title}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 text-center leading-relaxed">
                  {feature.description}
                </CardDescription>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Capabilities Section */}
      <div className="bg-gradient-to-r from-gray-50 to-gray-100 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h3 className="text-3xl font-bold text-gray-900 mb-4">
              Built for Modern Research
            </h3>
            <p className="text-lg text-gray-600">
              Leveraging cutting-edge technology for reliable and scalable molecular analysis
            </p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {capabilities.map((capability, index) => (
              <div key={index} className="flex flex-col items-center text-center group">
                <div className="bg-white p-4 rounded-full shadow-lg group-hover:shadow-xl transition-shadow duration-300 mb-4">
                  <capability.icon className="h-6 w-6 text-blue-600" />
                </div>
                <span className="text-sm font-medium text-gray-700">
                  {capability.text}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Actions Section */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="text-center mb-12">
          <h3 className="text-3xl font-bold text-gray-900 mb-4">
            Quick Actions
          </h3>
          <p className="text-lg text-gray-600">
            Jump straight into your molecular research workflow
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <Link to="/services/proteins" className="group">
            <Card className="h-full hover:shadow-xl transition-all duration-300 transform hover:scale-105 border-0 bg-gradient-to-br from-blue-50 to-blue-100">
              <CardHeader className="text-center">
                <Dna className="h-12 w-12 text-blue-600 mx-auto mb-4 group-hover:scale-110 transition-transform duration-300" />
                <CardTitle className="text-xl text-blue-900">Protein Analysis</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-blue-700 text-center">
                  Upload and analyze protein structures, detect binding pockets, and prepare for docking studies.
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link to="/services/ligands" className="group">
            <Card className="h-full hover:shadow-xl transition-all duration-300 transform hover:scale-105 border-0 bg-gradient-to-br from-purple-50 to-purple-100">
              <CardHeader className="text-center">
                <Atom className="h-12 w-12 text-purple-600 mx-auto mb-4 group-hover:scale-110 transition-transform duration-300" />
                <CardTitle className="text-xl text-purple-900">Ligand Processing</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-purple-700 text-center">
                  Process small molecules, calculate properties, and optimize structures for docking simulations.
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link to="/services/docking" className="group">
            <Card className="h-full hover:shadow-xl transition-all duration-300 transform hover:scale-105 border-0 bg-gradient-to-br from-green-50 to-green-100">
              <CardHeader className="text-center">
                <Target className="h-12 w-12 text-green-600 mx-auto mb-4 group-hover:scale-110 transition-transform duration-300" />
                <CardTitle className="text-xl text-green-900">Molecular Docking</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-green-700 text-center">
                  Run high-precision docking simulations and analyze protein-ligand interactions.
                </p>
              </CardContent>
            </Card>
          </Link>
        </div>
      </div>

      {/* CTA Section */}
      <div className="bg-gradient-to-r from-blue-600 to-purple-600 py-16">
        <div className="max-w-4xl mx-auto text-center px-4 sm:px-6 lg:px-8">
          <h3 className="text-3xl font-bold text-white mb-4">
            Ready to accelerate your research?
          </h3>
          <p className="text-xl text-blue-100 mb-8">
            Join researchers worldwide using MolDock Pro for breakthrough discoveries
          </p>
          <Link to="/services/proteins">
            <Button size="lg" variant="secondary" className="bg-white text-blue-600 hover:bg-gray-100 px-8 py-3 rounded-full shadow-lg hover:shadow-xl transition-all duration-300 transform hover:scale-105">
              Get Started Today
              <Zap className="ml-2 h-5 w-5" />
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default Home;
