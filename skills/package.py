"""Build the public standalone skill download using only the distribution files."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile, ZipInfo

folder = Path(__file__).resolve().parent
archive = folder / "MeterLuma-Skill-1.0.0.zip"
files = ["install.mjs", "meterluma/LICENSE", "meterluma/SKILL.md", "meterluma/agents/openai.yaml",
         "meterluma/assets/mark.svg", "meterluma/scripts/codex.mjs", "meterluma/scripts/report.mjs"]
with ZipFile(archive, "w") as target:
    for name in files:
        info = ZipInfo("MeterLuma-Skill/" + name, (2027, 1, 1, 0, 0, 0))
        info.create_system = 3
        info.external_attr = 0o100644 << 16
        target.writestr(info, (folder / name).read_bytes())
print(sha256(archive.read_bytes()).hexdigest())
