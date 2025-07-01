import streamlit as st
import os
import sys
from streamlit_molstar import st_molstar

# Print current user and Python version
try:
    user = os.getlogin()
except Exception:
    user = os.environ.get('USER', 'unknown')

# Get query parameters
params = st.experimental_get_query_params()
protein_path = params.get('protein', [None])[0]
ligand_path = params.get('ligand', [None])[0]  # This should be the prepared_pdb_path for ligands
docked_path = params.get('docked', [None])[0]

# All paths are relative to the backend root, so adjust to absolute paths
backend_root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
def abs_backend_path(rel_path):
    if rel_path is None:
        return None
    # Remove leading 'backend/' if present
    if rel_path.startswith('backend/'):
        rel_path = rel_path[len('backend/'):]
    rel_path = rel_path.replace("\\", os.sep).replace("/", os.sep)
    return os.path.abspath(os.path.join(backend_root, rel_path))

def debug_file(path, label):
    abs_path = os.path.abspath(path)
    exists = os.path.exists(path)
    isfile = os.path.isfile(path)
    if not exists:
        parent = os.path.dirname(abs_path)
        st.write(f'**{label} parent directory listing:**', parent)
        try:
            st.write(os.listdir(parent))
        except Exception as e:
            st.write(f'Error listing directory: {e}')

# Visualize the appropriate file with a larger viewer
if protein_path:
    abs_path = abs_backend_path(protein_path)
    debug_file(abs_path, 'Protein')
    if os.path.exists(abs_path):
        st_molstar(abs_path, height=700)
    else:
        st.error(f'Protein file not found: {abs_path}')
elif ligand_path:
    abs_path = abs_backend_path(ligand_path)
    debug_file(abs_path, 'Ligand (prepared_pdb_path)')
    if os.path.exists(abs_path):
        st_molstar(abs_path, height=700)
    else:
        st.error(f'Ligand file not found: {abs_path}')
elif docked_path:
    abs_path = abs_backend_path(docked_path)
    debug_file(abs_path, 'Docked complex')
    if os.path.exists(abs_path):
        st_molstar(abs_path, height=700)
    else:
        st.error(f'Docked complex file not found: {abs_path}')
else:
    st.info('No file provided in query string. Use ?protein=, ?ligand=, or ?docked= in the URL.') 