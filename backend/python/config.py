# import os

# # Java configuration
# JAVA_HOME = os.getenv('JAVA_HOME', r'C:\Program Files\Eclipse Adoptium\jdk-17.0.15.6-hotspot')
# JAVA_BIN = os.path.join(JAVA_HOME, 'bin', 'java.exe')

# # P2Rank configuration
# P2RANK_HOME = os.getenv('P2RANK_HOME', r'C:\Users\mukes\p2rank_2.5')
# P2RANK_JAR = os.path.join(P2RANK_HOME, 'bin', 'p2rank.jar')
# P2RANK_LIB = os.path.join(P2RANK_HOME, 'bin', 'lib', '*')
# P2RANK_CONFIG = os.path.join(P2RANK_HOME, 'config', 'default.groovy')

# P2RANK_CMD = [
#     JAVA_BIN,
#     '-cp', f'{P2RANK_JAR};{P2RANK_LIB}',
#     'cz.siret.prank.program.Main',
#     'predict'
# ] 

import os

# Java configuration
JAVA_HOME = os.getenv('JAVA_HOME', r'C:\Program Files\Eclipse Adoptium\jdk-17.0.15.6-hotspot')
JAVA_BIN = os.path.join(JAVA_HOME, 'bin', 'java.exe')

# P2Rank configuration
P2RANK_HOME = os.getenv('P2RANK_HOME', r'C:\Users\mukes\p2rank_2.5')
P2RANK_JAR = os.path.join(P2RANK_HOME, 'bin', 'p2rank.jar')
P2RANK_LIB = os.path.join(P2RANK_HOME, 'bin', 'lib', '*')
P2RANK_CONFIG = os.path.join(P2RANK_HOME, 'config', 'default.groovy')

P2RANK_CMD = [
    JAVA_BIN,
    '-cp', f'{P2RANK_JAR};{P2RANK_LIB}',
    'cz.siret.prank.program.Main',
    'predict'
] 