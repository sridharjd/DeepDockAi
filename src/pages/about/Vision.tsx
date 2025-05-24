
import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Target, Lightbulb, Globe, Zap, Users, Trophy } from 'lucide-react';

const Vision = () => {
  const values = [
    {
      icon: Zap,
      title: "Innovation",
      description: "Pushing the boundaries of computational drug discovery"
    },
    {
      icon: Users,
      title: "Collaboration",
      description: "Fostering partnerships across academic and industry research"
    },
    {
      icon: Globe,
      title: "Accessibility",
      description: "Making advanced tools available to researchers worldwide"
    },
    {
      icon: Trophy,
      title: "Excellence",
      description: "Delivering the highest quality in scientific computing"
    }
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-teal-50">
      <div className="container mx-auto px-6 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center space-x-3 mb-4">
            <div className="bg-gradient-to-br from-purple-600 to-pink-600 p-3 rounded-xl">
              <Target className="h-8 w-8 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">
                Vision & Mission
              </h1>
              <p className="text-slate-600">Our commitment to advancing drug discovery</p>
            </div>
          </div>
        </div>

        {/* Vision */}
        <Card className="mb-8 border-0 bg-gradient-to-r from-blue-600 to-teal-600 text-white">
          <CardContent className="p-8">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold mb-4 flex items-center">
                  <Lightbulb className="h-6 w-6 mr-2" />
                  Our Vision
                </h2>
                <p className="text-blue-100 text-lg max-w-3xl leading-relaxed">
                  To democratize access to cutting-edge molecular docking technologies, 
                  accelerating drug discovery and making computational tools accessible 
                  to researchers worldwide, regardless of their computational expertise.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Mission */}
        <Card className="mb-8 border-0 bg-white/60 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="flex items-center text-2xl">
              <Target className="h-6 w-6 mr-2 text-teal-600" />
              Our Mission
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4 text-slate-700">
              <p className="text-lg leading-relaxed">
                MolDock Pro is dedicated to bridging the gap between computational complexity 
                and practical drug discovery needs. We develop intuitive, web-based platforms 
                that integrate seamlessly with public databases and provide automated workflows 
                for molecular docking studies.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
                <div>
                  <h3 className="font-semibold text-slate-800 mb-2">What We Do</h3>
                  <ul className="space-y-2 text-sm">
                    <li className="flex items-start space-x-2">
                      <div className="w-2 h-2 bg-blue-600 rounded-full mt-2 flex-shrink-0"></div>
                      <span>Automate ligand and protein preparation workflows</span>
                    </li>
                    <li className="flex items-start space-x-2">
                      <div className="w-2 h-2 bg-blue-600 rounded-full mt-2 flex-shrink-0"></div>
                      <span>Integrate with PubChem and RCSB PDB databases</span>
                    </li>
                    <li className="flex items-start space-x-2">
                      <div className="w-2 h-2 bg-blue-600 rounded-full mt-2 flex-shrink-0"></div>
                      <span>Provide scalable virtual screening solutions</span>
                    </li>
                    <li className="flex items-start space-x-2">
                      <div className="w-2 h-2 bg-blue-600 rounded-full mt-2 flex-shrink-0"></div>
                      <span>Enable collaborative research environments</span>
                    </li>
                  </ul>
                </div>
                <div>
                  <h3 className="font-semibold text-slate-800 mb-2">Who We Serve</h3>
                  <ul className="space-y-2 text-sm">
                    <li className="flex items-start space-x-2">
                      <div className="w-2 h-2 bg-teal-600 rounded-full mt-2 flex-shrink-0"></div>
                      <span>Academic researchers and universities</span>
                    </li>
                    <li className="flex items-start space-x-2">
                      <div className="w-2 h-2 bg-teal-600 rounded-full mt-2 flex-shrink-0"></div>
                      <span>Pharmaceutical and biotech companies</span>
                    </li>
                    <li className="flex items-start space-x-2">
                      <div className="w-2 h-2 bg-teal-600 rounded-full mt-2 flex-shrink-0"></div>
                      <span>Graduate students and postdocs</span>
                    </li>
                    <li className="flex items-start space-x-2">
                      <div className="w-2 h-2 bg-teal-600 rounded-full mt-2 flex-shrink-0"></div>
                      <span>Research consortiums and collaboratives</span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Core Values */}
        <Card className="mb-8 border-0 bg-white/60 backdrop-blur-sm">
          <CardHeader>
            <CardTitle>Core Values</CardTitle>
            <CardDescription>
              The principles that guide our development and research efforts
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {values.map((value, index) => (
                <div key={index} className="text-center">
                  <div className="w-16 h-16 bg-gradient-to-br from-blue-600 to-teal-600 rounded-full flex items-center justify-center mx-auto mb-4">
                    <value.icon className="h-8 w-8 text-white" />
                  </div>
                  <h3 className="font-semibold text-slate-800 mb-2">{value.title}</h3>
                  <p className="text-sm text-slate-600">{value.description}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Impact Goals */}
        <Card className="border-0 bg-gradient-to-r from-purple-600 to-pink-600 text-white">
          <CardContent className="p-8">
            <h2 className="text-2xl font-bold mb-6 text-center">Impact Goals</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-center">
              <div>
                <div className="text-3xl font-bold mb-2">10,000+</div>
                <div className="text-purple-100">Researchers Served</div>
              </div>
              <div>
                <div className="text-3xl font-bold mb-2">1M+</div>
                <div className="text-purple-100">Compounds Processed</div>
              </div>
              <div>
                <div className="text-3xl font-bold mb-2">100+</div>
                <div className="text-purple-100">Publications Enabled</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Vision;
