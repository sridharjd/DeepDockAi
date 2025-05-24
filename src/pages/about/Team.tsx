
import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Users, Mail, Linkedin, Github } from 'lucide-react';

const Team = () => {
  const teamMembers = [
    {
      name: "Dr. Sarah Chen",
      role: "Lead Computational Biologist",
      expertise: ["Molecular Docking", "Drug Discovery", "Structural Biology"],
      image: "/placeholder.svg",
      bio: "10+ years in computational drug discovery with expertise in molecular docking algorithms and virtual screening."
    },
    {
      name: "Dr. Michael Rodriguez",
      role: "Bioinformatics Engineer",
      expertise: ["Python", "RDKit", "Database Design"],
      image: "/placeholder.svg",
      bio: "Software engineer specializing in cheminformatics tools and high-performance computing for drug discovery."
    },
    {
      name: "Dr. Emily Watson",
      role: "Research Scientist",
      expertise: ["Medicinal Chemistry", "ADMET", "Ligand Design"],
      image: "/placeholder.svg",
      bio: "Medicinal chemist with focus on ADMET prediction and lead optimization in pharmaceutical research."
    }
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-teal-50">
      <div className="container mx-auto px-6 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center space-x-3 mb-4">
            <div className="bg-gradient-to-br from-blue-600 to-teal-600 p-3 rounded-xl">
              <Users className="h-8 w-8 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-teal-600 bg-clip-text text-transparent">
                Our Team
              </h1>
              <p className="text-slate-600">Meet the experts behind MolDock Pro</p>
            </div>
          </div>
        </div>

        {/* Team Introduction */}
        <Card className="mb-8 border-0 bg-white/60 backdrop-blur-sm">
          <CardHeader>
            <CardTitle>World-Class Expertise</CardTitle>
            <CardDescription>
              Our multidisciplinary team combines computational biology, software engineering, 
              and medicinal chemistry to deliver cutting-edge molecular docking solutions.
            </CardDescription>
          </CardHeader>
        </Card>

        {/* Team Members */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
          {teamMembers.map((member, index) => (
            <Card key={index} className="border-0 bg-white/60 backdrop-blur-sm hover:bg-white/80 transition-all duration-200">
              <CardHeader className="text-center">
                <div className="w-24 h-24 bg-gradient-to-br from-blue-600 to-teal-600 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Users className="h-12 w-12 text-white" />
                </div>
                <CardTitle className="text-xl">{member.name}</CardTitle>
                <CardDescription className="text-blue-600 font-medium">
                  {member.role}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-slate-600 mb-4">{member.bio}</p>
                <div className="flex flex-wrap gap-2 mb-4">
                  {member.expertise.map((skill, skillIndex) => (
                    <Badge key={skillIndex} variant="secondary" className="text-xs">
                      {skill}
                    </Badge>
                  ))}
                </div>
                <div className="flex space-x-2">
                  <Mail className="h-4 w-4 text-slate-400 hover:text-blue-600 cursor-pointer" />
                  <Linkedin className="h-4 w-4 text-slate-400 hover:text-blue-600 cursor-pointer" />
                  <Github className="h-4 w-4 text-slate-400 hover:text-blue-600 cursor-pointer" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Join Our Team */}
        <Card className="border-0 bg-gradient-to-r from-blue-600 to-teal-600 text-white">
          <CardContent className="p-8 text-center">
            <h2 className="text-2xl font-bold mb-4">Join Our Team</h2>
            <p className="text-blue-100 mb-6 max-w-2xl mx-auto">
              We're always looking for talented researchers and engineers passionate about 
              computational drug discovery. Join us in revolutionizing molecular docking.
            </p>
            <div className="flex justify-center space-x-4">
              <Badge variant="secondary" className="bg-white text-blue-600">
                <Mail className="h-3 w-3 mr-1" />
                careers@moldockpro.com
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Team;
