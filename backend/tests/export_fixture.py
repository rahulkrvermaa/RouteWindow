"""Generate temporary browser test inputs from the verified replay."""

import json
from pathlib import Path

from fastapi.encoders import jsonable_encoder

from backend.app.main import demo

target = Path(__file__).parents[2] / ".validation"
target.mkdir(exist_ok=True)
(target / "demo.json").write_text(
    json.dumps(jsonable_encoder(demo(60))), encoding="utf8"
)
