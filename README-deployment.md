
# MolDock Pro - Local Deployment Guide

This guide will help you deploy the complete MolDock Pro application on your local machine with MySQL database.

## Prerequisites

1. **Node.js** (v16 or higher)
2. **MySQL Server** (v8.0 or higher)
3. **Git** (for cloning if needed)

## Step 1: Database Setup

### 1.1 Install MySQL
```bash
# On Ubuntu/Debian
sudo apt update
sudo apt install mysql-server

# On macOS (using Homebrew)
brew install mysql

# On Windows
# Download and install from https://dev.mysql.com/downloads/mysql/
```

### 1.2 Start MySQL Service
```bash
# On Ubuntu/Debian
sudo systemctl start mysql
sudo systemctl enable mysql

# On macOS
brew services start mysql

# On Windows
# MySQL service should start automatically
```

### 1.3 Create Database and User
```sql
-- Connect to MySQL as root
mysql -u root -p

-- Create database
CREATE DATABASE moldock_pro;

-- Create user (optional, you can use root)
CREATE USER 'moldock_user'@'localhost' IDENTIFIED BY 'your_password';
GRANT ALL PRIVILEGES ON moldock_pro.* TO 'moldock_user'@'localhost';
FLUSH PRIVILEGES;

-- Exit MySQL
EXIT;
```

### 1.4 Import Database Schema
```bash
# Import the schema
mysql -u root -p moldock_pro < mysql/001_create_schema.sql
```

## Step 2: Backend Setup

### 2.1 Navigate to Backend Directory
```bash
cd backend
```

### 2.2 Install Dependencies
```bash
npm install
```

### 2.3 Configure Environment Variables
```bash
# Copy and edit the .env file
cp .env.example .env

# Edit .env with your database credentials
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=moldock_pro

PORT=5000
NODE_ENV=development

JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
JWT_EXPIRES_IN=7d

FRONTEND_URL=http://localhost:5173
```

### 2.4 Start Backend Server
```bash
# Development mode (with auto-restart)
npm run dev

# Or production mode
npm start
```

The backend server will start on `http://localhost:5000`

## Step 3: Frontend Setup

### 3.1 Navigate to Frontend Directory
```bash
# From the backend directory
cd ..
```

### 3.2 Install Dependencies
```bash
npm install
```

### 3.3 Configure Environment Variables
The `.env` file is already configured to connect to the backend:
```
VITE_API_URL=http://localhost:5000/api
```

### 3.4 Start Frontend Development Server
```bash
npm run dev
```

The frontend will start on `http://localhost:5173`

## Step 4: Verify Installation

### 4.1 Check Backend Health
Open your browser and go to: `http://localhost:5000/api/health`

You should see:
```json
{
  "status": "OK",
  "message": "MolDock Pro Backend Server",
  "timestamp": "2024-01-XX..."
}
```

### 4.2 Check Frontend
Open your browser and go to: `http://localhost:5173`

You should see the MolDock Pro homepage.

### 4.3 Test Registration
1. Click "Register" in the top right
2. Create a new account
3. Try logging in
4. Access the protected services

## Step 5: Production Deployment (Optional)

### 5.1 Build Frontend for Production
```bash
npm run build
```

### 5.2 Serve Frontend with Backend
Update your backend to serve static files:

```javascript
// Add to backend/server.js
const path = require('path');

// Serve static files from the React app
app.use(express.static(path.join(__dirname, '../dist')));

// Catch all handler for React Router
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../dist/index.html'));
});
```

### 5.3 Start Production Server
```bash
cd backend
NODE_ENV=production npm start
```

## Troubleshooting

### Database Connection Issues
```bash
# Check if MySQL is running
sudo systemctl status mysql

# Check MySQL logs
sudo tail -f /var/log/mysql/error.log

# Test connection
mysql -u root -p -e "SHOW DATABASES;"
```

### Port Conflicts
If ports 5000 or 5173 are in use, change them in:
- Backend: `backend/.env` (PORT variable)
- Frontend: `vite.config.ts` or use `--port` flag

### CORS Issues
Make sure the `FRONTEND_URL` in backend `.env` matches your frontend URL.

### Permission Issues
```bash
# Fix npm permissions on Linux/macOS
sudo chown -R $(whoami) ~/.npm
```

## API Endpoints

The backend provides these endpoints:

- **Auth**: `POST /api/auth/signup`, `POST /api/auth/signin`, `POST /api/auth/signout`
- **Proteins**: `GET /api/proteins`, `POST /api/proteins`, `PUT /api/proteins/:id`, `DELETE /api/proteins/:id`
- **Ligands**: `GET /api/ligands`, `POST /api/ligands`
- **Jobs**: `GET /api/jobs`, `POST /api/jobs`, `PATCH /api/jobs/:id/progress`
- **Organizations**: `GET /api/organizations`, `POST /api/organizations`

## Security Notes

1. Change the `JWT_SECRET` in production
2. Use strong database passwords
3. Configure firewall rules for production
4. Enable MySQL SSL in production
5. Use environment variables for all secrets

## Support

If you encounter any issues:
1. Check the console logs in both frontend and backend
2. Verify database connection
3. Ensure all environment variables are set correctly
4. Check that all required ports are available

The application should now be fully functional with user authentication, protein/ligand management, job creation, and organization features!
