#!/usr/bin/env python3
"""Publish authorized audio to the existing Internet Archive service.

Install: python -m pip install internetarchive
Configure the official client locally: ia configure
Preview:
  python publish.py --title "Meu single" --artist "Meu artista" musica.mp3
Public upload (only with rights and permission to archive publicly):
  python publish.py --title "Meu single" --artist "Meu artista" musica.mp3 --rights-confirmed --publish
No platform account credentials belong in source control.
"""
import argparse
import json
import re
import shutil
import subprocess
import sys
import uuid
from pathlib import Path

AUDIO = {".mp3", ".wav", ".flac", ".ogg", ".opus", ".m4a", ".aiff", ".aif"}
IMAGE = {".jpg", ".jpeg", ".png"}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("audio", nargs="+", type=Path)
    parser.add_argument("--title", required=True)
    parser.add_argument("--artist", required=True)
    parser.add_argument("--cover", type=Path)
    parser.add_argument("--identifier", help="Optional existing attempt identifier; use only for your own release.")
    parser.add_argument("--description", default="")
    parser.add_argument("--rights-confirmed", action="store_true")
    parser.add_argument("--publish", action="store_true", help="Upload to a public archive.")
    args = parser.parse_args(argv)
    files = args.audio + ([args.cover] if args.cover else [])
    if not args.title.strip() or not args.artist.strip():
        parser.error("Title and artist must not be empty.")
    for path in args.audio:
        if path.suffix.lower() not in AUDIO or not path.is_file() or path.stat().st_size == 0:
            parser.error(f"Invalid audio file: {path}")
    if args.cover and (args.cover.suffix.lower() not in IMAGE or not args.cover.is_file() or args.cover.stat().st_size == 0):
        parser.error("Invalid cover image.")
    if len({f.name.casefold() for f in files}) != len(files):
        parser.error("File names must be distinct.")
    identifier = args.identifier or "piriquito-" + uuid.uuid4().hex
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{4,99}", identifier):
        parser.error("Invalid Internet Archive identifier.")
    metadata = {"mediatype": "audio", "title": args.title, "creator": args.artist}
    if args.description:
        metadata["description"] = args.description
    url = "https://archive.org/details/" + identifier
    if not args.publish:
        print(json.dumps({"status": "preview-only", "identifier": identifier, "files": [str(f) for f in files], "metadata": metadata}, ensure_ascii=False, indent=2))
        return 0
    if not args.rights_confirmed:
        parser.error("Confirm authorization for public archiving with --rights-confirmed.")
    ia = shutil.which("ia")
    if not ia:
        parser.error("Install the official internetarchive client and run ia configure.")
    if subprocess.run([ia, "configure", "--check"], check=False).returncode:
        print("Account not configured or credentials could not be verified. Run ia configure.", file=sys.stderr)
        return 1
    print("Uploading public item:", url, flush=True)
    command = [ia, "upload", identifier] + [str(f.resolve()) for f in files]
    command += ["--metadata=" + key + ":" + value for key, value in metadata.items()]
    command += ["--checksum", "--verify"]
    result = subprocess.run(command, check=False)
    if result.returncode:
        print("Upload not confirmed. Check the item before retrying with the same identifier:", url, file=sys.stderr)
        return result.returncode or 1
    print("Upload accepted by the client; public playback can require processing:", url)
    return 0


if __name__ == "__main__":
    sys.exit(main())
