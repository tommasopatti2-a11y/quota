import sys
from pathlib import Path

# Rende importabili flight_monitor.py e google_voli.py dalla radice del repository.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
