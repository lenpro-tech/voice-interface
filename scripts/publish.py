"""Forced SSH command. Only accept the two static sites, never extract arbitrary tar paths."""
import os
import re
import shutil
import sys
import tarfile
import tempfile
from pathlib import Path

ROOT = Path("/var/www/voice-interface")
ALLOWED = re.compile(r"(ru|en)/(?:docs/)?[a-zA-Z0-9_-]+\.(?:html|txt|md|xml|png|webp)|"
                     r"(ru|en)/assets/[a-zA-Z0-9_-]+\.(?:js|css|woff2)|"
                     r"(ru|en)/asr/(?:tinyasr\.wasm|en-ru-uk\.tzf\.gz|silero_vad\.onnx\.gz)")


def publish():
    target = Path(tempfile.mkdtemp(dir=str(ROOT), prefix="release-"))
    seen = set()
    size = 0
    try:
        with tarfile.open(fileobj=sys.stdin.buffer, mode="r|") as archive:
            for entry in archive:
                if entry.isdir():
                    continue
                name = entry.name
                size += entry.size
                if (not entry.isfile() or not ALLOWED.fullmatch(name)
                        or name in seen or len(seen) > 160 or size > 100_000_000):
                    raise ValueError("Invalid site archive")
                seen.add(name)
                path = target / name
                path.parent.mkdir(parents=True, exist_ok=True)
                with path.open("xb") as out:
                    shutil.copyfileobj(archive.extractfile(entry), out)
        for lang in ("ru", "en"):
            for name in ("index.html", "docs/index.html", "llms.txt", "AGENTS.md",
                         "asr/tinyasr.wasm", "asr/en-ru-uk.tzf.gz", "asr/silero_vad.onnx.gz"):
                if not (target / lang / name).stat().st_size:
                    raise ValueError("Empty file")
            # Keep cached HTML usable after an atomic switch.
            old = ROOT / "current" / lang / "assets"
            for asset in old.glob("*"):
                new = target / lang / "assets" / asset.name
                if not new.exists() and asset.is_file():
                    os.link(str(asset), str(new))
        target.chmod(0o755)
        link = ROOT / (target.name + ".link")
        link.symlink_to(target.name)
        os.replace(str(link), str(ROOT / "current"))
    except Exception:
        shutil.rmtree(str(target))
        raise
    print("Published " + target.name)


if __name__ == "__main__":
    os.umask(0o022)
    publish()
