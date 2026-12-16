"""Entry for the bundled, isolated Apple Silicon library process."""
from pathlib import Path
import sys

base=Path(__file__).resolve().parent
sys.path.insert(0,str(base))
from chemflow.library.http import desktop

desktop(str(base.parents[1]/"MacOS"/"LibraryWindow"))
