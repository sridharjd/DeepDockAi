
import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from '@/components/ui/navigation-menu';
import { Atom, Home, Settings, User, LogIn, UserPlus } from 'lucide-react';

const Navigation = () => {
  const location = useLocation();

  const isActive = (path: string) => {
    return location.pathname === path;
  };

  return (
    <header className="bg-white/80 backdrop-blur-md border-b border-slate-200/60 sticky top-0 z-50">
      <div className="container mx-auto px-6 py-4">
        <div className="flex items-center justify-between">
          <Link to="/" className="flex items-center space-x-3">
            <div className="bg-gradient-to-br from-blue-600 to-teal-600 p-3 rounded-xl">
              <Atom className="h-8 w-8 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-teal-600 bg-clip-text text-transparent">
                MolDock Pro
              </h1>
              <p className="text-sm text-slate-600">In Silico Molecular Docking Service</p>
            </div>
          </Link>

          <NavigationMenu>
            <NavigationMenuList>
              <NavigationMenuItem>
                <Link to="/" className={`px-4 py-2 rounded-md transition-colors ${isActive('/') ? 'bg-blue-100 text-blue-700' : 'hover:bg-slate-100'}`}>
                  <Home className="h-4 w-4 inline mr-2" />
                  Home
                </Link>
              </NavigationMenuItem>

              <NavigationMenuItem>
                <NavigationMenuTrigger>Services</NavigationMenuTrigger>
                <NavigationMenuContent>
                  <div className="w-80 p-4">
                    <div className="space-y-3">
                      <Link to="/services/protein-preparation" className="block p-3 rounded-lg hover:bg-slate-50">
                        <div className="font-medium text-slate-900">Protein Preparation</div>
                        <div className="text-sm text-slate-600">Process and prepare protein structures from PDB</div>
                      </Link>
                      <Link to="/services/ligand-preparation" className="block p-3 rounded-lg hover:bg-slate-50">
                        <div className="font-medium text-slate-900">Ligand Preparation</div>
                        <div className="text-sm text-slate-600">Prepare small molecules from PubChem or SMILES</div>
                      </Link>
                      <Link to="/services/docking" className="block p-3 rounded-lg hover:bg-slate-50">
                        <div className="font-medium text-slate-900">Molecular Docking</div>
                        <div className="text-sm text-slate-600">AutoDock Vina integration for virtual screening</div>
                      </Link>
                    </div>
                  </div>
                </NavigationMenuContent>
              </NavigationMenuItem>

              <NavigationMenuItem>
                <NavigationMenuTrigger>About</NavigationMenuTrigger>
                <NavigationMenuContent>
                  <div className="w-60 p-4">
                    <div className="space-y-3">
                      <Link to="/about/team" className="block p-2 rounded-lg hover:bg-slate-50">
                        <div className="font-medium text-slate-900">Our Team</div>
                      </Link>
                      <Link to="/about/vision" className="block p-2 rounded-lg hover:bg-slate-50">
                        <div className="font-medium text-slate-900">Vision & Mission</div>
                      </Link>
                    </div>
                  </div>
                </NavigationMenuContent>
              </NavigationMenuItem>

              <NavigationMenuItem>
                <Link to="/contact" className={`px-4 py-2 rounded-md transition-colors ${isActive('/contact') ? 'bg-blue-100 text-blue-700' : 'hover:bg-slate-100'}`}>
                  Contact
                </Link>
              </NavigationMenuItem>
            </NavigationMenuList>
          </NavigationMenu>

          <div className="flex items-center space-x-2">
            <Badge variant="secondary" className="bg-green-100 text-green-700 hover:bg-green-200">
              v1.0 Beta
            </Badge>
            <Link to="/login">
              <Button variant="outline" size="sm">
                <LogIn className="h-4 w-4 mr-2" />
                Login
              </Button>
            </Link>
            <Link to="/register">
              <Button size="sm">
                <UserPlus className="h-4 w-4 mr-2" />
                Register
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Navigation;
