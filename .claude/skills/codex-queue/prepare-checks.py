#!/usr/bin/env python3

import hashlib
import json
import shlex
import subprocess
import sys
from pathlib import Path


def strings(value, label):
    if not isinstance(value, list) or not value or any(
        not isinstance(item, str) or not item.strip() for item in value
    ):
        raise ValueError(label + " must be a nonempty array of nonempty strings")
    return value


def keys(value, required, optional, label):
    if not isinstance(value, dict) or not required <= value.keys() or value.keys() - required - optional:
        raise ValueError(label + " has missing or unknown fields")


def relative_path(value):
    path = Path(value)
    if path.is_absolute() or ".." in path.parts or path == Path("."):
        raise ValueError("paths must be relative to the checkout: " + value)
    return path


def local_path(root, value):
    path = relative_path(value)
    resolved = (root / path).resolve()
    if root not in resolved.parents:
        raise ValueError("path escapes the checkout: " + value)
    return resolved


def prepare(root, state, config_file):
    if not config_file.exists():
        print("- No .codex-queue.json is configured. Follow the repository's check instructions; do not infer an install command or impose a blanket verification hold.")
        return
    config = json.loads(config_file.read_text())
    keys(config, {"version", "checks"}, {"dependencies"}, "configuration")
    if type(config["version"]) is not int or config["version"] != 1:
        raise ValueError("configuration version must be 1")
    checks = config["checks"]
    if not isinstance(checks, list) or not checks:
        raise ValueError("checks must be a nonempty array")
    names = set()
    for check in checks:
        keys(check, {"name", "command", "paths", "sandbox"}, set(), "check")
        name = check["name"]
        if not isinstance(name, str) or not name.strip() or name in names:
            raise ValueError("check names must be nonempty and unique")
        names.add(name)
        strings(check["command"], "check command")
        for pattern in strings(check["paths"], "check paths"):
            relative_path(pattern)
        if type(check["sandbox"]) is not bool:
            raise ValueError("check sandbox must be a boolean")
    dependencies = config.get("dependencies")
    if dependencies is not None:
        keys(dependencies, {"command", "lockfiles", "outputs"}, set(), "dependencies")
        command = strings(dependencies["command"], "dependency command")
        lockfiles = [local_path(root, path) for path in strings(dependencies["lockfiles"], "lockfiles")]
        outputs = [local_path(root, path) for path in strings(dependencies["outputs"], "outputs")]
        digest = hashlib.sha256(json.dumps(dependencies, sort_keys=True).encode())
        for path in lockfiles:
            digest.update(path.relative_to(root).as_posix().encode() + b"\0")
            digest.update(path.read_bytes())
        fingerprint = digest.hexdigest()
        stamp = state / "dependencies.sha256"
        cached = stamp.read_text().strip() if stamp.exists() else None
        if cached != fingerprint or not all(path.exists() for path in outputs):
            state.mkdir(parents=True, exist_ok=True)
            if stamp.exists():
                stamp.unlink()
            print("codex checks: preparing dependencies: " + shlex.join(command), file=sys.stderr)
            result = subprocess.run(command, cwd=root, stdout=sys.stderr)
            if result.returncode:
                raise ValueError("dependency install failed (exit %s); worker not launched" % result.returncode)
            if not all(path.exists() for path in outputs):
                raise ValueError("dependency install did not create configured outputs; worker not launched")
            temporary = stamp.with_suffix(".tmp")
            temporary.write_text(fingerprint + "\n")
            temporary.replace(stamp)
        else:
            print("codex checks: dependencies unchanged; install skipped", file=sys.stderr)
    print("- Project checks are declared in the default branch's .codex-queue.json.")
    if dependencies is not None:
        inputs = json.dumps(dependencies["lockfiles"])
        print("- Dependencies are installed for the contents these files had when this run started: %s. Do not install packages inside the sandbox." % inputs)
        print("- If you change any of those files after this preparation, or check out a branch where they differ, the installed dependencies are stale and sandbox check results do not count. Implementation workers then push the draft PR, keep In progress and Claim, exit before Needs review, and record a Verification hold: comment naming dependency preparation and the tiers it leaves unverified. Reviewers treat those tiers as unverified and record the gap.")
    print("- Compare the complete PR diff against each tier's paths (repository-relative glob patterns). Run every applicable sandbox tier, plus repository-required checks. If no tier covers the diff, including docs/rules-only work outside those paths, no tier hold is needed. Do not skip a tier that explicitly covers docs or rules.")
    for check in checks:
        print("- Check tier %s: %s; covered paths: %s; %s." % (
            json.dumps(check["name"]), shlex.join(check["command"]),
            json.dumps(check["paths"]),
            "run inside the sandbox" if check["sandbox"] else "coordinator-only; unavailable in the sandbox",
        ))
    print("- Implementation workers: when all applicable checks pass, hand off normally to Needs review in this run, without a Verification hold comment. A coordinator-only tier the coordinator reports as passed at the current head is satisfied and needs no hold. When an applicable coordinator-only tier remains, push the draft PR, keep In progress and Claim, and exit before Needs review. Record a Verification hold: comment naming exactly the remaining tiers and the checks that passed. Never use a hold for a failed claim or a failing check; fix check failures before pushing. Reviewers instead follow review-task-queue's verification and handoff rules; these worker transitions do not apply to them.")


if __name__ == "__main__":
    try:
        prepare(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve(), Path(sys.argv[3]).resolve())
    except (OSError, ValueError) as error:
        print("codex checks: " + str(error), file=sys.stderr)
        sys.exit(1)
