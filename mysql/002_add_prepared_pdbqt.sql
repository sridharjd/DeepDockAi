-- Add prepared_pdbqt column to proteins table
ALTER TABLE proteins
ADD COLUMN prepared_pdbqt LONGTEXT AFTER preparation_settings; 