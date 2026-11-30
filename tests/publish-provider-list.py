"""Offline regression for the two-object publisher. Run with python3 tests/publish-provider-list.py."""
import json
import os
from pathlib import Path
from shutil import copy2
from subprocess import DEVNULL, run
import sys
from tempfile import TemporaryDirectory


def openssl(*args, check=True):
    return run(["openssl", *args], check=check, stdout=DEVNULL, stderr=DEVNULL)


def stub(command, args):
    # Only the command-line boundaries are simulated. Signatures bind actual fixture bytes.
    root = Path(os.environ["FIXTURE"])
    remote = root / "remote"
    if command == "curl":
        output = Path(args[args.index("--output") + 1])
        name = args[-1].split("?")[0].rsplit("/", 1)[-1]
        copy2(remote / name, output)
        print("200", end="")
    elif command == "cargo":
        if os.environ.get("NO_MATCHING_TESTS"):
            print("test result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 100 filtered out; finished in 0.01s")
            return
        if any("signed_list_passes_publisher_checks" in arg for arg in args):
            result = openssl("dgst", "-sha256", "-verify", root / "public.pem", "-signature",
                             os.environ["METERLUMA_VERIFY_PROVIDER_SIG"], os.environ["METERLUMA_VERIFY_PROVIDER_LIST"], check=False)
            if result.returncode:
                sys.exit(1)
        print("test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.01s")
    elif command == "npx" and "signer" in args:
        openssl("dgst", "-sha256", "-sign", root / "private.pem", "-out", args[-1] + ".sig", args[-1])
    elif command == "npx" and "put" in args:
        name = args[args.index("put") + 1].rsplit("/", 1)[-1]
        if os.environ.get("INTERRUPT_LIST") and name == "list.json":
            sys.exit(1)
        copy2(args[args.index("--file") + 1], remote / name)
        with (root / "writes").open("a") as log:
            print(name, file=log)
    else:
        raise AssertionError(f"Unexpected fixture command {command}")


def exercise():
    repo = Path(__file__).resolve().parents[1]
    with TemporaryDirectory(prefix="meterluma-publish-") as path:
        root = Path(path)
        for directory in ["scripts", "src/additional", "bin", "remote"]:
            (root / directory).mkdir(parents=True)
        script = root / "scripts/publish-provider-list.sh"
        copy2(repo / "scripts/publish-provider-list.sh", script)
        for command in ["npx", "curl", "cargo", "security"]:
            shim = root / "bin" / command
            shim.write_text(f'#!/bin/sh\nexec "{sys.executable}" "{Path(__file__).resolve()}" {command} "$@"\n')
            shim.chmod(0o755)
        openssl("genrsa", "-out", root / "private.pem", "2048")
        openssl("pkey", "-in", root / "private.pem", "-pubout", "-out", root / "public.pem")
        env = {**os.environ, "FIXTURE": path, "PATH": str(root / "bin") + os.pathsep + os.environ["PATH"],
               "METERLUMA_PROVIDER_LIST_KEY": str(root / "private.pem"), "TAURI_SIGNING_PRIVATE_KEY_PASSWORD": "fixture"}
        old, candidate = (json.dumps({"schema": 1, "version": n, "providers": []}).encode() for n in [1, 2])
        source = root / "src/additional/provider-list.json"
        public_list, public_sig = root / "remote/list.json", root / "remote/list.json.sig"
        source.write_bytes(candidate)
        public_list.write_bytes(old)
        openssl("dgst", "-sha256", "-sign", root / "private.pem", "-out", public_sig, public_list)
        previous_signature = public_sig.read_bytes()

        def publish(*args, succeeds, interrupted=False, missing_test=False):
            result = run(["sh", script, *args], cwd=root, env={**env, "INTERRUPT_LIST": "1" if interrupted else "",
                         "NO_MATCHING_TESTS": "1" if missing_test else ""},
                         capture_output=True, text=True)
            assert (result.returncode == 0) == succeeds, result.stderr

        publish(succeeds=False, missing_test=True)
        publish(succeeds=False, interrupted=True)
        journal, = (root / "artifacts/local").glob("provider-list-v2.*")
        assert public_list.read_bytes() == old and public_sig.read_bytes() != previous_signature
        candidate_signature = public_sig.read_bytes()
        # Unknown syntax, unrelated content at the old version, a newer version and an unrelated
        # signature must all stop recovery without writing either remote object.
        for unexpected in [b"{", old + b"\n", json.dumps({"schema": 1, "version": 3, "providers": []}).encode()]:
            public_list.write_bytes(unexpected)
            publish("--resume", journal, succeeds=False)
        public_list.write_bytes(old)
        public_sig.write_bytes(b"unverified")
        publish("--resume", journal, succeeds=False)
        public_sig.write_bytes(candidate_signature)
        source.write_bytes(candidate + b"\n")
        publish("--resume", journal, succeeds=False)
        source.write_bytes(candidate)
        # Resume cannot sign again, even if the publisher's private key is unavailable.
        (root / "private.pem").unlink()
        publish("--resume", journal, succeeds=True)
        publish("--resume", journal, succeeds=True)
        assert public_list.read_bytes() == candidate and public_sig.read_bytes() == candidate_signature
        assert (root / "writes").read_text().splitlines() == ["list.json.sig", "list.json"]
        print("PASS interrupted publication resumed exactly once; unknown states and modified candidates were rejected.")


if __name__ == "__main__":
    if len(sys.argv) == 1:
        exercise()
    else:
        stub(sys.argv[1], sys.argv[2:])
