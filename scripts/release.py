#!/usr/bin/env python3
"""Release helpers for Lamella (standard library only).

  release.py notes    --version 0.2.0
      Print the CHANGELOG.md section for a version (used as GitHub release notes).

  release.py manifest --version 0.2.0 --zip dist/lamella_0.2.0.0.zip --url <download url>
      Add (or replace) a version entry in manifest.json: checksum, timestamp, changelog, targetAbi.

Versions: tags and CHANGELOG use three parts (0.2.0); Jellyfin uses four (0.2.0.0).
"""
import argparse
import datetime as dt
import hashlib
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "manifest.json"
CHANGELOG = ROOT / "CHANGELOG.md"
PLUGIN_GUID = "3c5ad408-9a6f-458f-bd21-006c20de0638"
TARGET_ABI = "12.4.0.0"


def four_part(version: str) -> str:
    parts = version.split(".")
    if not 1 <= len(parts) <= 4 or not all(p.isdigit() for p in parts):
        sys.exit(f"invalid version: {version}")
    return ".".join((parts + ["0", "0", "0"])[:4])


def three_part(version: str) -> str:
    return ".".join(four_part(version).split(".")[:3])


def changelog_section(version: str) -> str:
    """Text under '## <version>' up to the next '## ' heading."""
    text = CHANGELOG.read_text(encoding="utf-8")
    pattern = rf"^## \[?{re.escape(three_part(version))}\]?[^\n]*\n(.*?)(?=^## |\Z)"
    match = re.search(pattern, text, flags=re.M | re.S)
    if not match:
        sys.exit(f"CHANGELOG.md has no section for {three_part(version)}")
    return match.group(1).strip()


def md5(path: pathlib.Path) -> str:
    h = hashlib.md5()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def cmd_notes(args):
    print(changelog_section(args.version))


def cmd_manifest(args):
    version = four_part(args.version)
    zip_path = pathlib.Path(args.zip)
    if not zip_path.is_file():
        sys.exit(f"zip not found: {zip_path}")

    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    plugin = next((p for p in manifest if p.get("guid") == PLUGIN_GUID), None)
    if plugin is None:
        sys.exit("manifest.json has no Lamella entry")

    entry = {
        "version": version,
        "changelog": changelog_section(args.version),
        "targetAbi": args.target_abi,
        "sourceUrl": args.url,
        "checksum": md5(zip_path),
        "timestamp": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    versions = [v for v in plugin.get("versions", []) if v.get("version") != version]
    plugin["versions"] = [entry] + versions  # newest first

    MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"manifest.json: Lamella {version} ({entry['checksum']})")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)

    notes = sub.add_parser("notes")
    notes.add_argument("--version", required=True)
    notes.set_defaults(func=cmd_notes)

    man = sub.add_parser("manifest")
    man.add_argument("--version", required=True)
    man.add_argument("--zip", required=True)
    man.add_argument("--url", required=True)
    man.add_argument("--target-abi", default=TARGET_ABI)
    man.set_defaults(func=cmd_manifest)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
