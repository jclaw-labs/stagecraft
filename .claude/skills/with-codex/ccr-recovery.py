#!/usr/bin/env python3
import argparse
import fcntl
import math
import os
from pathlib import Path
import re
import subprocess
import sys
import time
import uuid


STATE = Path.home() / ".codex-runs" / "ccr-recovery"
# ccr start waits up to 35s for its own startup lock, then up to 30s for its daemon.
STOP_SECONDS, START_SECONDS, WAIT_SECONDS = 30, 75, 180


def generation():
    try:
        value = (STATE / "generation").read_text().strip()
    except FileNotFoundError:
        return "initial"
    if not re.fullmatch(r"[0-9a-f]{32}", value):
        raise ValueError("invalid CCR recovery generation")
    return value


def acquire(lock, timeout):
    deadline = time.monotonic() + timeout
    while True:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return
        except BlockingIOError:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise TimeoutError("timed out waiting for shared CCR recovery lock")
            time.sleep(min(0.1, remaining))


def gateway_ready(log):
    return subprocess.run(
        ["nc", "-z", "127.0.0.1", "3456"], stdin=subprocess.DEVNULL,
        stdout=log, stderr=log, timeout=2,
    ).returncode == 0


def restart(log):
    environment = os.environ.copy()
    options = environment.get("NODE_OPTIONS", "")
    environment["NODE_OPTIONS"] = (
        f"{options} --network-family-autoselection-attempt-timeout=2000".strip()
    )
    restarting = STATE / "restarting"
    restarting.touch()
    for command, seconds in ((["ccr", "stop"], STOP_SECONDS), (["ccr", "start"], START_SECONDS)):
        result = subprocess.run(
            command, env=environment, stdin=subprocess.DEVNULL,
            stdout=log, stderr=log, timeout=seconds,
        )
        if result.returncode:
            if gateway_ready(log):
                restarting.unlink()
            return result.returncode if result.returncode > 0 else 1
    for attempt in range(10):
        if gateway_ready(log):
            pending = STATE / "generation.next"
            pending.write_text(uuid.uuid4().hex)
            pending.replace(STATE / "generation")
            restarting.unlink()
            return 0
        if attempt < 9:
            time.sleep(1)
    raise TimeoutError("restarted gateway did not become ready")


def forget_finished_restart():
    """Drop a failed restart's record once the gateway is back, so a later deliberate stop stays stopped."""
    restarting = STATE / "restarting"
    if not restarting.exists():
        return
    with (STATE / "lock").open("a+") as lock:
        acquire(lock, 0)
        if gateway_ready(subprocess.DEVNULL):
            restarting.unlink()


def finish_restart(log_path, timeout):
    """Wait out another run's restart, or redo one that left the gateway down.

    A gateway that no recovery stopped stays down: someone may have stopped it on purpose.
    """
    STATE.mkdir(parents=True, exist_ok=True)
    with (STATE / "lock").open("a+") as lock, open(log_path, "ab", buffering=0) as log:
        acquire(lock, timeout)
        if gateway_ready(log):
            (STATE / "restarting").unlink(missing_ok=True)
            return 0
        if not (STATE / "restarting").exists():
            return 1
        print("codex-run: an earlier recovery left the gateway down; restarting it")
        return restart(log)


def recover(since, log_path, timeout):
    STATE.mkdir(parents=True, exist_ok=True)
    with (STATE / "lock").open("a+") as lock:
        acquire(lock, timeout)
        try:
            current = generation()
        except (OSError, ValueError) as error:
            print(f"codex-run: replacing unreadable CCR recovery generation: {error}", file=sys.stderr)
            current = since
        if current != since:
            print("codex-run: another run recovered CCR; skipping restart")
            return 0
        lock.seek(0)
        lock.truncate()
        lock.write(str(os.getpid()))
        lock.flush()
        with open(log_path, "ab", buffering=0) as log:
            return restart(log)


def main():
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("generation")
    recovery = commands.add_parser("recover")
    recovery.add_argument("--since", required=True)
    for command in (recovery, commands.add_parser("finish-restart")):
        command.add_argument("--log", required=True)
        command.add_argument("--wait-seconds", type=float, default=WAIT_SECONDS)
    args = parser.parse_args()
    try:
        if args.command == "generation":
            try:
                print(generation())
            except (OSError, ValueError) as error:
                # A lock holder replaces the bad file after its restart, so recovery stays on.
                print(f"codex-run: ignoring unreadable CCR recovery generation: {error}", file=sys.stderr)
                print("initial")
            try:
                forget_finished_restart()
            except (OSError, subprocess.TimeoutExpired):
                pass  # A held lock means a restart is running; the next launch checks again.
            return 0
        if not math.isfinite(args.wait_seconds) or args.wait_seconds < 0:
            parser.error("--wait-seconds must be finite and nonnegative")
        if args.command == "finish-restart":
            return finish_restart(args.log, args.wait_seconds)
        if args.since != "initial" and not re.fullmatch(r"[0-9a-f]{32}", args.since):
            parser.error("--since must be a recovery generation")
        return recover(args.since, args.log, args.wait_seconds)
    except (OSError, ValueError, subprocess.TimeoutExpired) as error:
        print(f"codex-run: CCR recovery failed: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
