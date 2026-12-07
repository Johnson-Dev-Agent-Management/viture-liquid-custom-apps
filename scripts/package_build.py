"""Pack the already-tested dist files with a loopback launcher and source revision."""

import hashlib
from pathlib import Path
import subprocess
import sys
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


def package(destination):
    revision = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    files = [
        "dist/index.html", "dist/app.js", "dist/style.css",
        "scripts/serve.js", "package.json", "README.md",
    ]
    entries = {name: Path(name).read_bytes() for name in files}
    entries["BUILD-REVISION.txt"] = (revision + "\n").encode("ascii")
    with ZipFile(destination, "w") as archive:
        for name, payload in entries.items():
            # Fixed entry metadata makes repeat packaging of these bytes deterministic.
            entry = ZipInfo(name)
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, payload, compress_type=ZIP_DEFLATED)
    return hashlib.sha256(destination.read_bytes()).hexdigest()


if __name__ == "__main__":
    print(package(Path(sys.argv[1])))
