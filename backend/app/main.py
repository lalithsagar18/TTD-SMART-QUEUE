"""Run with:  uvicorn app.main:app"""

import logging

from .config import load_config
from .server import create_app

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")

app = create_app(load_config())
