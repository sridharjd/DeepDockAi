const fetch = require('node-fetch'); // Or just use built-in fetch if Node.js v18+

const API_BASE_URL = 'http://localhost:5000/api';

async function testLigandPreparation() {
    const ligandIdsToProcess = ['83f3189b-5ef1-4a48-a900-84480b2da5cd']; // REPLACE with an actual Ligand ID from your database

    // IMPORTANT: Replace this with a valid JWT token from your logged-in user.
    // See instructions above on how to obtain it.
    const JWT_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiIwYmU4NzM0Mi1kMDFmLTQ3NGUtOGE3MC0zYjM0ZWY4YmYxMzMiLCJpYXQiOjE3NDk2MjcxOTYsImV4cCI6MTc1MDIzMTk5Nn0.23h_TiXNwo3ZB5GORWc-9ZiAO2pD4HlvrCffFOjN5io'; 

    const preparationSettings = {
        calculate_properties: true,
        generate_conformers: true,
        optimize_geometry: true,
        assign_charges: true,
        ph: 7.4,
        max_conformers: 10,
        output_format: 'PDBQT',
    };

    try {
        console.log('Starting ligand preparation test...');
        console.log('Ligand IDs:', ligandIdsToProcess);
        console.log('Preparation Settings:', preparationSettings);

        const response = await fetch(`${API_BASE_URL}/ligands/process`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${JWT_TOKEN}`,
            },
            body: JSON.stringify({
                ligand_ids: ligandIdsToProcess,
                preparation_settings: preparationSettings,
            }),
        });

        const data = await response.json();

        if (response.ok) {
            console.log('Ligand preparation initiated successfully:', data);
        } else {
            console.error('Error initiating ligand preparation:', response.status, response.statusText);
            console.error('Error details:', data);
        }
    } catch (error) {
        console.error('An unexpected error occurred during test:', error);
    }
}

testLigandPreparation(); 