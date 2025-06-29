import pandas as pd
import mysql.connector

# Connect to MySQL
conn = mysql.connector.connect(
    host='localhost',
    user='root',
    password='newpass123',
    database='moldock_pro'
)

cursor = conn.cursor()
cursor.execute("SELECT * FROM ligands")

# Get column names
columns = [desc[0] for desc in cursor.description]

# Fetch all rows
rows = cursor.fetchall()

# Create DataFrame and export to CSV
df = pd.DataFrame(rows, columns=columns)
df.to_csv('ligands.csv', index=False)

print("Export complete!")

# Close connection
cursor.close()
conn.close()