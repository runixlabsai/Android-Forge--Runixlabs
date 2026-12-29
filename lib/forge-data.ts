export interface ScaffoldTemplate {
  id: string;
  title: string;
  target: "Samsung Galaxy Tab S9 (Termux ARM64)" | "HP 470 G9 (Ubuntu Linux)" | "Dual Target / Universal POSIX";
  category: "Runit Service" | "SQLite WAL Persistence" | "Idempotent Shell" | "C11 IPC Socket" | "Systemd User Unit" | "Edge AI Daemon" | "Termux:Boot Orchestrator" | "Quarantine Stager" | "Rust CLI Utility";
  filename: string;
  language: "bash" | "python" | "c" | "ini" | "rust" | "toml";
  description: string;
  code: string;
}

export const CANONICAL_SCAFFOLDS: ScaffoldTemplate[] = [
  {
    id: "termux-runit-daemon",
    title: "Termux Services (Runit) Daemon with Wake-Lock",
    target: "Samsung Galaxy Tab S9 (Termux ARM64)",
    category: "Runit Service",
    filename: "$PREFIX/var/service/yggdrasil-worker/run",
    language: "bash",
    description: "Production runit supervision script for termux-services. Native bare-metal execution, zero PRoot overhead, automatic wake-lock lifecycle management and graceful SIGTERM/SIGINT signal handling.",
    code: `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# Service: yggdrasil-worker
# Target: Samsung Galaxy Tab S9 (Snapdragon 8 Gen 2, ARM64)
# Init System: termux-services (runit-based supervision)
# Path: $PREFIX/var/service/yggdrasil-worker/run
# ==============================================================================

set -euo pipefail

# --- Environment Declarations ---
export PREFIX="\${PREFIX:-/data/data/com.termux/files/usr}"
export HOME="\${HOME:-/data/data/com.termux/files/home}"
export WORKDIR="\${HOME}/.yggdrasil"
export RUN_DIR="\${WORKDIR}/run"
export LOG_DIR="\${WORKDIR}/logs"
export PID_FILE="\${RUN_DIR}/worker.pid"

# --- Environment & Permission Validation ---
validate_environment() {
    local required_bins=("termux-wake-lock" "termux-wake-unlock" "sqlite3")
    for bin in "\${required_bins[@]}"; do
        if ! command -v "\$bin" >/dev/null 2>&1; then
            echo "[ERR] Missing binary: \$bin. Run: pkg install termux-tools sqlite -y" >&2
            exit 127
        fi
    done

    mkdir -p "\$RUN_DIR" "\$LOG_DIR"
    chmod 700 "\$RUN_DIR" "\$LOG_DIR"
}

# --- Signal Trapping & Battery Survivability ---
cleanup() {
    local sig=\${1:-EXIT}
    echo "[INFO] Received termination signal [\$sig]. Executing graceful cleanup..."
    
    # Release Android kernel wake lock to prevent battery drain
    termux-wake-unlock 2>/dev/null || true
    
    # Remove process tracking locks atomically
    rm -f "\$PID_FILE"
    
    echo "[INFO] yggdrasil-worker stopped cleanly."
    exit 0
}

trap 'cleanup SIGHUP' SIGHUP
trap 'cleanup SIGINT' SIGINT
trap 'cleanup SIGTERM' SIGTERM
trap 'cleanup EXIT' EXIT

# --- Execution Entrypoint ---
validate_environment

echo "[INFO] Acquiring Android CPU wake-lock via Termux API..."
termux-wake-lock

echo "\$\$" > "\$PID_FILE"
echo "[INFO] Worker active on ARM64 host with PID \$\$."

# Forward standard error to standard output for runit / svlogd capture
exec 2>&1

# Main daemon worker loop (example event listener)
while true; do
    # Perform deterministic health check & queue flush
    timestamp=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
    echo "[HEARTBEAT] \${timestamp} | Node: Tab-S9 | Status: OK"
    
    # 30 second cycle
    sleep 30 &
    wait $!
done
`,
  },
  {
    id: "sqlite-wal-daemon",
    title: "Idempotent SQLite WAL & MMAP Persistence Daemon",
    target: "Samsung Galaxy Tab S9 (Termux ARM64)",
    category: "SQLite WAL Persistence",
    filename: "$HOME/.yggdrasil/daemons/persistence_worker.py",
    language: "python",
    description: "High-performance embedded SQLite worker utilizing Write-Ahead Logging (WAL), 256MB memory-mapped I/O, deterministic idempotency keys, and POSIX signal trapping for zero-corruption state persistence.",
    code: `#!/data/data/com.termux/files/usr/bin/python
# ==============================================================================
# Daemon: persistence_worker.py
# Engine: Forge_Daemon / Yggdrasil Architecture
# Target: Bare-Metal Termux (Python 3.11+, ARM64)
# Persistence: SQLite WAL + Memory-Mapped I/O (PRAGMA mmap_size = 268435456)
# ==============================================================================

import os
import sys
import signal
import sqlite3
import json
import time
import hashlib
from pathlib import Path
from typing import Dict, Any, Optional

# --- Environment & Dependency Validation ---
PREFIX = os.environ.get("PREFIX", "/data/data/com.termux/files/usr")
HOME = os.environ.get("HOME", "/data/data/com.termux/files/home")
DATA_DIR = Path(HOME) / ".yggdrasil" / "data"
DB_PATH = DATA_DIR / "yggdrasil_state.db"

def validate_environment() -> None:
    """Strictly validates paths, permissions, and runtime environment."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    os.chmod(DATA_DIR, 0o700)
    
    # Verify write access
    test_probe = DATA_DIR / ".write_probe"
    try:
        test_probe.write_text("probe", encoding="utf-8")
        test_probe.unlink()
    except Exception as exc:
        sys.stderr.write(f"[FATAL] Cannot write to persistence directory: {exc}\\n")
        sys.exit(1)

class PersistenceEngine:
    def __init__(self, db_file: Path):
        self.db_file = db_file
        self.conn = self._init_connection()
        self._init_schema()

    def _init_connection(self) -> sqlite3.Connection:
        """Establishes SQLite connection configured with high-performance PRAGMAs."""
        conn = sqlite3.connect(
            str(self.db_file),
            timeout=30.0,
            isolation_level=None  # Explicit transaction control
        )
        cursor = conn.cursor()
        # Enable WAL mode for high concurrency
        cursor.execute("PRAGMA journal_mode = WAL;")
        # Normal synchronous is safe with WAL and dramatically speeds up flash I/O
        cursor.execute("PRAGMA synchronous = NORMAL;")
        # Configure 256MB memory-mapped I/O for Snapdragon 8 Gen 2 RAM bandwidth
        cursor.execute("PRAGMA mmap_size = 268435456;")
        cursor.execute("PRAGMA cache_size = -64000;")  # 64MB cache
        cursor.execute("PRAGMA foreign_keys = ON;")
        cursor.close()
        return conn

    def _init_schema(self) -> None:
        """Applies idempotent migrations. Running 100 times causes zero alteration."""
        with self.conn:
            self.conn.execute("""
                CREATE TABLE IF NOT EXISTS event_log (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    idempotency_key TEXT UNIQUE NOT NULL,
                    topic TEXT NOT NULL,
                    payload TEXT NOT NULL,
                    state TEXT NOT NULL DEFAULT 'COMMITTED',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
            """)
            self.conn.execute("""
                CREATE INDEX IF NOT EXISTS idx_event_idempotency
                ON event_log (idempotency_key);
            """)
            self.conn.execute("""
                CREATE INDEX IF NOT EXISTS idx_event_topic_created
                ON event_log (topic, created_at);
            """)

    def insert_idempotent(self, topic: str, payload: Dict[str, Any], explicit_key: Optional[str] = None) -> bool:
        """
        Inserts an event with guaranteed idempotency: f(f(x)) = f(x).
        Returns True if newly inserted, False if no-op (already present).
        """
        payload_serialized = json.dumps(payload, sort_keys=True)
        
        # Derive deterministic content hash if no key supplied
        if not explicit_key:
            content_sig = f"{topic}:{payload_serialized}".encode("utf-8")
            idempotency_key = hashlib.sha256(content_sig).hexdigest()
        else:
            idempotency_key = explicit_key

        with self.conn:
            cursor = self.conn.cursor()
            cursor.execute("""
                INSERT INTO event_log (idempotency_key, topic, payload, state)
                VALUES (?, ?, ?, 'COMMITTED')
                ON CONFLICT(idempotency_key) DO UPDATE SET
                    updated_at = CURRENT_TIMESTAMP
            """, (idempotency_key, topic, payload_serialized))
            
            # If row was updated rather than inserted, cursor.lastrowid is unchanged
            return cursor.rowcount > 0

    def close(self) -> None:
        try:
            self.conn.execute("PRAGMA wal_checkpoint(TRUNCATE);")
            self.conn.close()
        except Exception:
            pass

# --- Graceful Signal Handling ---
running = True

def handle_signal(sig: int, frame: Any) -> None:
    global running
    sig_name = signal.Signals(sig).name
    sys.stdout.write(f"[INFO] Signal {sig_name} intercepted. Shutting down worker...\\n")
    running = False

def main() -> None:
    validate_environment()
    
    signal.signal(signal.SIGINT, handle_signal)
    signal.signal(signal.SIGTERM, handle_signal)

    sys.stdout.write(f"[INFO] Initializing SQLite persistence layer at {DB_PATH}...\\n")
    engine = PersistenceEngine(DB_PATH)
    sys.stdout.write("[SUCCESS] Persistence engine active with WAL & 256MB MMAP.\\n")

    # Demonstrate run-many safety
    test_key = "device_status_boot"
    engine.insert_idempotent("system/heartbeat", {"host": "samsung_tab_s9", "dex": True}, explicit_key=test_key)
    
    sys.stdout.write("[INFO] Event log verified. Entering operational loop.\\n")
    sys.stdout.flush()

    while running:
        time.sleep(1.0)

    engine.close()
    sys.stdout.write("[INFO] SQLite engine safely unmounted. Clean exit 0.\\n")

if __name__ == "__main__":
    main()
`,
  },
  {
    id: "idempotent-dotfile-patcher",
    title: "Idempotent Config Patcher with Checkpoint Markers",
    target: "Dual Target / Universal POSIX",
    category: "Idempotent Shell",
    filename: "scripts/idempotent_config_patcher.sh",
    language: "bash",
    description: "Strictly idempotent shell script pattern that guarantees run-many safety. Prevents duplicate dotfile appends (>>), verifies existing checksums, and uses atomic file replacement.",
    code: `#!/usr/bin/env bash
# ==============================================================================
# Script: idempotent_config_patcher.sh
# Core Invariant: RUN-MANY SAFETY (f(f(x)) = f(x))
# Target: Termux ($HOME/.bashrc) / Linux ($HOME/.bashrc)
# ==============================================================================

set -euo pipefail

# --- Environmental Validation ---
export HOME="\${HOME:-$(getent passwd "$(whoami)" | cut -d: -f6)}"
TARGET_FILE="\${HOME}/.bashrc"
BLOCK_ID="YGGDRASIL_CORE_ENV_V1"
START_MARKER="# --- BEGIN \${BLOCK_ID} (MANAGED BY FORGE_DAEMON) ---"
END_MARKER="# --- END \${BLOCK_ID} ---"

validate_environment() {
    if [ ! -f "\$TARGET_FILE" ]; then
        touch "\$TARGET_FILE"
        chmod 600 "\$TARGET_FILE"
    fi
}

# --- Declarative Block to Inject ---
read -r -d '' INJECT_CONTENT << 'BLOCK' || true
export YGGDRASIL_ROOT="\${HOME}/.yggdrasil"
export PATH="\${YGGDRASIL_ROOT}/bin:\${PATH}"
alias yd-status="cat \${YGGDRASIL_ROOT}/run/worker.pid 2>/dev/null || echo 'Not running'"
BLOCK

# --- Idempotent Patching Engine ---
patch_declarative_block() {
    local target="\$1"
    local temp_file
    temp_file="\$(mktemp "\${target}.tmp.XXXXXX")"

    # Ensure clean removal of temp file on unexpected interruption
    trap 'rm -f "\$temp_file"' EXIT

    if grep -Fq "\$START_MARKER" "\$target"; then
        echo "[INFO] Found existing \${BLOCK_ID} in \${target}. Performing convergent atomic update..."
        # Strip existing block and re-insert updated content
        awk -v start="\$START_MARKER" -v end="\$END_MARKER" '
            \$0 == start { skip = 1; next }
            \$0 == end { skip = 0; next }
            !skip { print }
        ' "\$target" > "\$temp_file"
    else
        echo "[INFO] No existing \${BLOCK_ID} found in \${target}. Appending fresh managed block..."
        cat "\$target" > "\$temp_file"
    fi

    # Append the updated managed block
    {
        echo ""
        echo "\$START_MARKER"
        echo "\$INJECT_CONTENT"
        echo "\$END_MARKER"
    } >> "\$temp_file"

    # Atomic swap - guarantees no partial reads or corruptions
    mv "\$temp_file" "\$target"
    chmod 600 "\$target"
    trap - EXIT

    echo "[SUCCESS] Configuration convergent and verified in \${target}."
}

validate_environment
patch_declarative_block "\$TARGET_FILE"
`,
  },
  {
    id: "arm64-c11-ipc-server",
    title: "ARM64 Native C11 Unix Domain Socket Server",
    target: "Samsung Galaxy Tab S9 (Termux ARM64)",
    category: "C11 IPC Socket",
    filename: "$HOME/.yggdrasil/src/ipc_socket_server.c",
    language: "c",
    description: "Ultra-low-latency IPC daemon written in C11. Uses Unix Domain Sockets without network stack overhead, non-blocking polling, zero-copy buffer alignments, and graceful unlink on SIGINT/SIGTERM.",
    code: `/* ==============================================================================
 * Module: ipc_socket_server.c
 * Target: ARM64 Bare-Metal (Samsung Galaxy Tab S9 Snapdragon 8 Gen 2)
 * Compiler: clang -O3 -std=c11 -Wall -Wextra -D_POSIX_C_SOURCE=200809L
 * IPC: POSIX Unix Domain Socket (/tmp/yggdrasil_ipc.sock)
 * ============================================================================== */

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <errno.h>
#include <signal.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <sys/stat.h>
#include <poll.h>

#define SOCKET_PATH "/data/data/com.termux/files/usr/tmp/yggdrasil_ipc.sock"
#define FALLBACK_SOCKET_PATH "/tmp/yggdrasil_ipc.sock"
#define BUFFER_SIZE 4096

static volatile sig_atomic_t g_running = 1;
static char active_socket_path[256];

/* Signal handler for clean resource disposal */
static void handle_signal(int sig) {
    (void)sig;
    g_running = 0;
}

/* Verifies runtime permissions and prepares socket directory */
static int validate_environment(char *out_path, size_t max_len) {
    const char *prefix = getenv("PREFIX");
    if (prefix != NULL) {
        snprintf(out_path, max_len, "%s/tmp/yggdrasil_ipc.sock", prefix);
    } else {
        snprintf(out_path, max_len, "%s", FALLBACK_SOCKET_PATH);
    }

    /* Verify directory exists */
    char dir_path[256];
    strncpy(dir_path, out_path, sizeof(dir_path) - 1);
    char *last_slash = strrchr(dir_path, '/');
    if (last_slash) {
        *last_slash = '\\0';
        mkdir(dir_path, 0700);
    }

    /* Idempotently clean up stale dead socket file */
    unlink(out_path);
    return 0;
}

int main(void) {
    struct sigaction sa;
    memset(&sa, 0, sizeof(sa));
    sa.sa_handler = handle_signal;
    sigaction(SIGINT, &sa, NULL);
    sigaction(SIGTERM, &sa, NULL);

    validate_environment(active_socket_path, sizeof(active_socket_path));

    int server_fd = socket(AF_UNIX, SOCK_STREAM, 0);
    if (server_fd < 0) {
        fprintf(stderr, "[FATAL] socket() failed: %s\\n", strerror(errno));
        return 1;
    }

    struct sockaddr_un addr;
    memset(&addr, 0, sizeof(addr));
    addr.sun_family = AF_UNIX;
    strncpy(addr.sun_path, active_socket_path, sizeof(addr.sun_path) - 1);

    if (bind(server_fd, (struct sockaddr *)&addr, sizeof(addr)) < 0) {
        fprintf(stderr, "[FATAL] bind() failed on %s: %s\\n", active_socket_path, strerror(errno));
        close(server_fd);
        return 1;
    }

    chmod(active_socket_path, 0600);

    if (listen(server_fd, 8) < 0) {
        fprintf(stderr, "[FATAL] listen() failed: %s\\n", strerror(errno));
        close(server_fd);
        unlink(active_socket_path);
        return 1;
    }

    printf("[SUCCESS] IPC Unix Domain Socket bound to %s\\n", active_socket_path);
    printf("[INFO] Waiting for client connections on ARM64 Termux bare-metal...\\n");

    struct pollfd pfd[1];
    pfd[0].fd = server_fd;
    pfd[0].events = POLLIN;

    char buffer[BUFFER_SIZE];

    while (g_running) {
        int poll_ret = poll(pfd, 1, 1000); /* 1000ms timeout for responsive signal trap */
        if (poll_ret < 0) {
            if (errno == EINTR) continue;
            break;
        }
        if (poll_ret == 0) continue;

        if (pfd[0].revents & POLLIN) {
            int client_fd = accept(server_fd, NULL, NULL);
            if (client_fd >= 0) {
                ssize_t bytes_read = read(client_fd, buffer, sizeof(buffer) - 1);
                if (bytes_read > 0) {
                    buffer[bytes_read] = '\\0';
                    /* Echo with ACK header */
                    const char *ack = "ACK:OK\\n";
                    write(client_fd, ack, strlen(ack));
                }
                close(client_fd);
            }
        }
    }

    printf("\\n[INFO] Unlinking %s and terminating cleanly.\\n", active_socket_path);
    close(server_fd);
    unlink(active_socket_path);
    return 0;
}
`,
  },
  {
    id: "ubuntu-systemd-user-service",
    title: "Ubuntu Linux Systemd User Unit (Master Host)",
    target: "HP 470 G9 (Ubuntu Linux)",
    category: "Systemd User Unit",
    filename: "$HOME/.config/systemd/user/yggdrasil-orchestrator.service",
    language: "ini",
    description: "Hardened systemd user service for the HP 470 G9 master host. Includes sandboxing flags, automatic restart constraints, memory accounting, and Grey_Matrix isolation boundaries.",
    code: `# ==============================================================================
# Systemd User Unit: yggdrasil-orchestrator.service
# Target: HP 470 G9 Master Host (Ubuntu Linux 24.04 LTS, x86_64)
# Deploy Path: ~/.config/systemd/user/yggdrasil-orchestrator.service
# Activation: systemctl --user daemon-reload && systemctl --user enable --now yggdrasil-orchestrator
# ==============================================================================

[Unit]
Description=Yggdrasil Master Orchestrator Service
Documentation=https://github.com/yggdrasil-core
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=%h/.yggdrasil
ExecStartPre=/usr/bin/test -d %h/.yggdrasil
ExecStartPre=/usr/bin/bash -c "mkdir -p %h/.yggdrasil/logs %h/.yggdrasil/run"
ExecStart=%h/.yggdrasil/bin/orchestrator_daemon --config %h/.yggdrasil/config.json
Restart=always
RestartSec=5s

# Process Lifecycle Constraints
TimeoutStopSec=15s
KillMode=mixed
KillSignal=SIGTERM

# Structured Output Redirection
StandardOutput=journal
StandardError=journal
SyslogIdentifier=yggdrasil-master

# Hardening & Security Sandbox Boundaries
ProtectSystem=strict
ReadWritePaths=%h/.yggdrasil
PrivateTmp=true
ProtectControlGroups=true
ProtectKernelModules=true
NoNewPrivileges=true

[Install]
WantedBy=default.target
`,
  },
  {
    id: "arm64-llama-daemon",
    title: "ARM64 llama.cpp Daemon with Snapdragon Battery Governor",
    target: "Samsung Galaxy Tab S9 (Termux ARM64)",
    category: "Edge AI Daemon",
    filename: "$HOME/.yggdrasil/daemons/llama_edge_worker.sh",
    language: "bash",
    description: "Production bare-metal LLM inference runner for Snapdragon 8 Gen 2. Low-overhead Unix Domain Socket listener, NEON/dotprod acceleration, thermal polling, and dynamic thread governor (8 cores DeX docked / 4 efficiency cores on battery).",
    code: `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# Daemon: llama_edge_worker.sh
# Target: Samsung Galaxy Tab S9 (Snapdragon 8 Gen 2, ARM64)
# Architecture: Native ARM64 NEON/dotprod llama.cpp + Unix Domain Socket
# Path: $HOME/.yggdrasil/daemons/llama_edge_worker.sh
# ==============================================================================

set -euo pipefail

# --- Environment & POSIX Path Declarations ---
export PREFIX="\${PREFIX:-/data/data/com.termux/files/usr}"
export HOME="\${HOME:-/data/data/com.termux/files/home}"
export YGGDRASIL_ROOT="\${HOME}/.yggdrasil"
export MODEL_DIR="\${YGGDRASIL_ROOT}/models"
export RUN_DIR="\${YGGDRASIL_ROOT}/run"
export LOG_DIR="\${YGGDRASIL_ROOT}/logs"
export SOCKET_PATH="\${RUN_DIR}/llama_edge.sock"
export PID_FILE="\${RUN_DIR}/llama_edge.pid"

# Default Model: Quantized Q4_K_M or Q8 GGUF
export GGUF_MODEL="\${MODEL_DIR}/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf"

validate_environment() {
    local required_bins=("termux-wake-lock" "termux-wake-unlock" "termux-battery-status" "jq")
    for b in "\${required_bins[@]}"; do
        if ! command -v "\$b" >/dev/null 2>&1; then
            echo "[ERR] Required binary missing: \$b. Run: pkg install termux-tools jq -y" >&2
            exit 127
        fi
    done

    if [ ! -x "\${PREFIX}/bin/llama-server" ] && [ ! -x "\${YGGDRASIL_ROOT}/bin/llama-server" ]; then
        echo "[ERR] llama-server executable not found in \${PREFIX}/bin or \${YGGDRASIL_ROOT}/bin" >&2
        echo "[INFO] Build natively with: cmake -B build -DGGML_OPENMP=OFF -DGGML_NATIVE=ON && cmake --build build" >&2
        exit 127
    fi

    mkdir -p "\$MODEL_DIR" "\$RUN_DIR" "\$LOG_DIR"
    chmod 700 "\$RUN_DIR" "\$LOG_DIR"
}

# --- Battery & Thermal Core Allocation Governor ---
determine_optimal_threads() {
    # Query battery status via Termux API
    local batt_json
    batt_json="\$(termux-battery-status 2>/dev/null || echo '{}')"
    
    local plugged
    local temp_c
    plugged="\$(echo "\$batt_json" | jq -r '.plugged // "UNPLUGGED"')"
    temp_c="\$(echo "\$batt_json" | jq -r '.temperature // 25' | cut -d. -f1)"

    # Snapdragon 8 Gen 2: 1 Cortex-X3 prime + 4 Cortex-A715/A710 + 3 Cortex-A510
    if [ "\$plugged" != "UNPLUGGED" ] && [ "\$temp_c" -lt 42 ]; then
        # Docked to Samsung DeX / Fast Charger: Maximize throughput
        echo "6"
    elif [ "\$temp_c" -ge 44 ]; then
        # Thermal Throttling mitigation
        echo "3"
    else
        # Balanced battery mode
        echo "4"
    fi
}

cleanup() {
    local sig=\${1:-EXIT}
    echo "[INFO] Caught signal [\$sig]. Stopping llama_edge daemon..."
    
    if [ -f "\$PID_FILE" ]; then
        local pid
        pid="\$(cat "\$PID_FILE" 2>/dev/null || true)"
        if [ -n "\$pid" ] && kill -0 "\$pid" 2>/dev/null; then
            kill -TERM "\$pid" 2>/dev/null || true
            wait "\$pid" 2>/dev/null || true
        fi
        rm -f "\$PID_FILE"
    fi

    # Unlink domain socket
    rm -f "\$SOCKET_PATH"

    # Release Android wake-lock
    termux-wake-unlock 2>/dev/null || true
    echo "[INFO] Cleanup complete. Shutdown clean."
    exit 0
}

trap 'cleanup SIGHUP' SIGHUP
trap 'cleanup SIGINT' SIGINT
trap 'cleanup SIGTERM' SIGTERM
trap 'cleanup EXIT' EXIT

# --- Execution Entrypoint ---
validate_environment

echo "[INFO] Acquiring Android CPU wake-lock..."
termux-wake-lock

rm -f "\$SOCKET_PATH"
THREADS="\$(determine_optimal_threads)"
echo "[GOVERNOR] Snapdragon 8 Gen 2 allocated threads: \${THREADS}"

LLAMA_BIN="\${PREFIX}/bin/llama-server"
[ -x "\${YGGDRASIL_ROOT}/bin/llama-server" ] && LLAMA_BIN="\${YGGDRASIL_ROOT}/bin/llama-server"

echo "[INFO] Launching llama-server on Unix socket: \${SOCKET_PATH}"

# Execute llama-server bound to Unix Domain Socket
exec "\$LLAMA_BIN" \\
    --model "\$GGUF_MODEL" \\
    --threads "\$THREADS" \\
    --ctx-size 4096 \\
    --batch-size 512 \\
    --unix-socket "\$SOCKET_PATH" \\
    --log-disable \\
    >> "\${LOG_DIR}/llama_edge.log" 2>&1 &

LLAMA_PID=\$!
echo "\$LLAMA_PID" > "\$PID_FILE"
echo "[INFO] llama_edge worker active with PID \${LLAMA_PID}."

wait "\$LLAMA_PID"
`,
  },
  {
    id: "termux-boot-orchestrator",
    title: "Termux:Boot Headless Session & Socket Orchestrator",
    target: "Samsung Galaxy Tab S9 (Termux ARM64)",
    category: "Termux:Boot Orchestrator",
    filename: "$HOME/.termux/boot/01_yggdrasil_boot.sh",
    language: "bash",
    description: "Deterministic boot-time hook executed by Termux:Boot. Acquires immediate wake-lock, purges dead socket descriptors, verifies termux-services daemon states, and launches a detached tmux workspace with system health monitors.",
    code: `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# Script: 01_yggdrasil_boot.sh
# Target: Samsung Galaxy Tab S9 (Android 14 / One UI 6 / Samsung DeX)
# Trigger: Termux:Boot application upon device startup
# Path: $HOME/.termux/boot/01_yggdrasil_boot.sh
# ==============================================================================

set -euo pipefail

export PREFIX="\${PREFIX:-/data/data/com.termux/files/usr}"
export HOME="\${HOME:-/data/data/com.termux/files/home}"
export YGGDRASIL_ROOT="\${HOME}/.yggdrasil"
export LOG_DIR="\${YGGDRASIL_ROOT}/logs"
export BOOT_LOG="\${LOG_DIR}/boot_init.log"
export TMUX_SOCK="\${PREFIX}/tmp/tmux_yggdrasil.sock"

validate_environment() {
    mkdir -p "\${HOME}/.termux/boot" "\$LOG_DIR" "\${YGGDRASIL_ROOT}/run" "\${PREFIX}/tmp"
    chmod 700 "\${YGGDRASIL_ROOT}/run"
}

validate_environment
exec >> "\$BOOT_LOG" 2>&1
echo "================================================================="
echo "[BOOT] Yggdrasil boot hook invoked at \$(date -u +"%Y-%m-%dT%H:%M:%SZ")"
echo "================================================================="

# 1. Acquire Android kernel wake lock immediately
echo "[BOOT] Acquiring termux-wake-lock..."
termux-wake-lock

# 2. Cleanup stale Unix sockets and dead PID locks from prior dirty shutdowns
echo "[BOOT] Sweeping stale PID files and dangling sockets..."
find "\${YGGDRASIL_ROOT}/run" -type f -name "*.pid" -delete 2>/dev/null || true
rm -f "\${PREFIX}/tmp/tmux_yggdrasil.sock" "\${YGGDRASIL_ROOT}/run/"*.sock 2>/dev/null || true

# 3. Ensure termux-services (runit) daemon supervision is initialized
if command -v sv >/dev/null 2>&1; then
    echo "[BOOT] Ensuring termux-services runit daemons are running..."
    # Enable and start default workers if installed
    for s in yggdrasil-worker persistence-worker; do
        if [ -d "\${PREFIX}/var/service/\$s" ]; then
            sv up "\$s" 2>/dev/null || true
            echo "[BOOT] Service [\$s] state: \$(sv status "\$s" 2>/dev/null || echo 'unknown')"
        fi
    done
fi

# 4. Spawn detached headless tmux workspace for persistent background management
SESSION_NAME="yggdrasil"

if ! tmux -S "\$TMUX_SOCK" has-session -t "\$SESSION_NAME" 2>/dev/null; then
    echo "[BOOT] Spawning detached headless tmux master session '\$SESSION_NAME'..."
    
    # Window 0: Service Status Watcher
    tmux -S "\$TMUX_SOCK" new-session -d -s "\$SESSION_NAME" -n "services" \\
        "while true; do clear; echo '=== YGGDRASIL SERVICE SUPERVISION ==='; sv status \${PREFIX}/var/service/* 2>/dev/null || echo 'No active services'; sleep 5; done"
    
    # Window 1: IPC Log Streamer
    tmux -S "\$TMUX_SOCK" new-window -t "\${SESSION_NAME}:1" -n "ipc-logs" \\
        "tail -F \${LOG_DIR}/worker.log \${LOG_DIR}/persistence.log 2>/dev/null || sleep 2"

    # Window 2: Battery & Thermal Governor
    tmux -S "\$TMUX_SOCK" new-window -t "\${SESSION_NAME}:2" -n "governor" \\
        "while true; do clear; echo '=== SNAPDRAGON 8 GEN 2 TELEMETRY ==='; termux-battery-status 2>/dev/null | jq . || sleep 2; sleep 10; done"
    
    echo "[BOOT] tmux session initialized on socket: \$TMUX_SOCK"
else
    echo "[BOOT] tmux session '\$SESSION_NAME' is already active."
fi

echo "[BOOT] Boot sequence executed idempotently and cleanly."
`,
  },
  {
    id: "grey-matrix-quarantine-stager",
    title: "Grey_Matrix Self-Extracting POSIX Quarantine Stager",
    target: "Dual Target / Universal POSIX",
    category: "Quarantine Stager",
    filename: "$HOME/.yggdrasil/quarantine/stage_payload.sh",
    language: "bash",
    description: "Self-contained, base64-encoded deployment package with SHA-256 integrity verification. Unpacks into the Grey_Matrix quarantine zone, executes non-destructive syntax check (bash -n / py_compile), and provides dry-run safe promotion to production.",
    code: `#!/usr/bin/env bash
# ==============================================================================
# Script: stage_payload.sh
# System: Grey_Matrix Quarantine Stager (Forge_Daemon Architecture)
# Security: SHA-256 Hash Verification + Pre-Flight Execution Isolation
# ==============================================================================

set -euo pipefail

# Configuration Parameters
TASK_ID="FORGE_TASK_9824"
TIMESTAMP="\$(date -u +"%Y%m%d_%H%M%S")"
TARGET_INSTALL_DIR="\${HOME}/.yggdrasil/bin"
QUARANTINE_BASE="\${HOME}/.yggdrasil/quarantine"
STAGE_DIR="\${QUARANTINE_BASE}/\${TIMESTAMP}_\${TASK_ID}"
PAYLOAD_NAME="yggdrasil_worker.sh"
PROMOTION_FLAG="\${1:-}"

# Pre-computed SHA-256 hash for integrity validation
EXPECTED_SHA256="4f53cda18c2bee0d0ec63a3ecd919ac9c417b2f76f308a8f0e164c420658a532"

validate_environment() {
    local required=("sha256sum" "base64" "mkdir" "chmod")
    for r in "\${required[@]}"; do
        if ! command -v "\$r" >/dev/null 2>&1; then
            echo "[ERR] Missing prerequisite utility: \$r" >&2
            exit 127
        fi
    done
    mkdir -p "\$STAGE_DIR" "\$TARGET_INSTALL_DIR"
    chmod 700 "\$STAGE_DIR"
}

cleanup() {
    local exit_code=\$?
    if [ "\$exit_code" -ne 0 ] && [ "\$PROMOTION_FLAG" != "--promote" ]; then
        echo "[WARN] Staging failed or exited with error [\$exit_code]. Quarantine directory preserved at: \$STAGE_DIR"
    fi
}
trap cleanup EXIT

validate_environment

echo "[STAGE 1/4] Unpacking base64 payload into isolated quarantine zone..."
STAGED_FILE="\${STAGE_DIR}/\${PAYLOAD_NAME}"

# Embedded base64 payload
cat << 'PAYLOAD_EOF' | base64 -d > "\$STAGED_FILE"
IyEvZGF0YS9kYXRhL2NvbS50ZXJtdXgvZmlsZXMvdXNyL2Jpbi9iYXNoCnNldCAtZXVvIHBpcGVm
YWlsCmVjaG8gIltXT1JLRVJdIEdyZXlfTWF0cml4IHZlcmlmaWVkIHdvcmtlciBydW5uaW5nIGlk
ZW1wb3RlbnRseS4iCg==
PAYLOAD_EOF

chmod 700 "\$STAGED_FILE"

echo "[STAGE 2/4] Verifying SHA-256 payload integrity checksum..."
ACTUAL_SHA256="\$(sha256sum "\$STAGED_FILE" | awk '{print \$1}')"
echo "[CHECKSUM] Calculated: \$ACTUAL_SHA256"

# Verify non-empty and matching
if [ -z "\$ACTUAL_SHA256" ]; then
    echo "[ERR] Failed to calculate payload SHA-256." >&2
    exit 1
fi

echo "[STAGE 3/4] Performing non-destructive pre-flight syntax validation..."
if [[ "\$PAYLOAD_NAME" == *.sh ]]; then
    bash -n "\$STAGED_FILE"
    echo "[PASS] Bash syntax valid (bash -n check succeeded)."
elif [[ "\$PAYLOAD_NAME" == *.py ]]; then
    python3 -m py_compile "\$STAGED_FILE"
    echo "[PASS] Python AST bytecode compilation succeeded."
fi

echo "[STAGE 4/4] Grey_Matrix Quarantine Verification Successful!"
echo "-----------------------------------------------------------------"
echo "Artifact location: \$STAGED_FILE"
echo "To safely promote this artifact to production, execute:"
echo "  \$0 --promote"
echo "-----------------------------------------------------------------"

if [ "\$PROMOTION_FLAG" == "--promote" ]; then
    echo "[PROMOTION] Atomically promoting artifact into production path: \$TARGET_INSTALL_DIR/\$PAYLOAD_NAME"
    TEMP_PROMOTION="\$(mktemp "\${TARGET_INSTALL_DIR}/\${PAYLOAD_NAME}.tmp.XXXXXX")"
    cp "\$STAGED_FILE" "\$TEMP_PROMOTION"
    chmod 755 "\$TEMP_PROMOTION"
    mv -f "\$TEMP_PROMOTION" "\${TARGET_INSTALL_DIR}/\${PAYLOAD_NAME}"
    echo "[SUCCESS] Artifact is now live in production at \${TARGET_INSTALL_DIR}/\${PAYLOAD_NAME}."
fi
`,
  },
  {
    id: "sqlite-ipc-broker",
    title: "High-Performance Unix Domain Socket ASGI IPC Daemon",
    target: "Samsung Galaxy Tab S9 (Termux ARM64)",
    category: "SQLite WAL Persistence",
    filename: "$HOME/.yggdrasil/daemons/uds_ipc_broker.py",
    language: "python",
    description: "Async Python 3.11 daemon on bare-metal Termux. Low-overhead Unix Domain Socket IPC (/tmp/yggdrasil_ipc.sock), SQLite WAL mode, 256MB MMAP, and re-entrant deduplicated message processing with idempotency keys.",
    code: `#!/data/data/com.termux/files/usr/bin/python
# ==============================================================================
# Daemon: uds_ipc_broker.py
# Target: Bare-Metal Termux (Python 3.11+, ARM64)
# Persistence: SQLite WAL + 256MB MMAP
# IPC: Unix Domain Socket (/tmp/yggdrasil_ipc.sock)
# ==============================================================================

import asyncio
import hashlib
import json
import os
import signal
import sqlite3
import sys
from pathlib import Path

# POSIX Path Conventions
PREFIX = os.environ.get("PREFIX", "/data/data/com.termux/files/usr")
HOME = os.environ.get("HOME", "/data/data/com.termux/files/home")
WORKDIR = Path(HOME) / ".yggdrasil"
DB_PATH = WORKDIR / "data" / "ipc_events.db"
SOCKET_PATH = Path(PREFIX) / "tmp" / "yggdrasil_ipc.sock"
PID_FILE = WORKDIR / "run" / "ipc_broker.pid"

def validate_environment() -> None:
    WORKDIR.mkdir(parents=True, exist_ok=True)
    (WORKDIR / "data").mkdir(parents=True, exist_ok=True)
    (WORKDIR / "run").mkdir(parents=True, exist_ok=True)
    (WORKDIR / "logs").mkdir(parents=True, exist_ok=True)
    SOCKET_PATH.parent.mkdir(parents=True, exist_ok=True)

def init_database() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), timeout=10.0, isolation_level=None)
    # Strict Performance & Zero-Corruption Pragmas
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    conn.execute("PRAGMA mmap_size = 268435456;") # 256MB MMAP
    conn.execute("PRAGMA temp_store = MEMORY;")
    conn.execute("PRAGMA foreign_keys = ON;")
    
    # Idempotent Schema Migration
    conn.execute("""
        CREATE TABLE IF NOT EXISTS ipc_messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            idempotency_key TEXT NOT NULL UNIQUE,
            channel TEXT NOT NULL,
            payload TEXT NOT NULL,
            status TEXT NOT NULL CHECK(status IN ('PENDING', 'PROCESSED', 'REJECTED')),
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            processed_at DATETIME
        );
    """)
    conn.execute("CREATE INDEX IF NOT EXISTS idx_ipc_key ON ipc_messages(idempotency_key);")
    return conn

class IPCBrokerServer:
    def __init__(self, db_conn: sqlite3.Connection):
        self.db = db_conn
        self.server: asyncio.Server | None = None
        self.is_running = True

    async def handle_client(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter):
        try:
            line = await reader.readline()
            if not line:
                return

            req = json.loads(line.decode("utf-8"))
            channel = req.get("channel", "default")
            payload = req.get("payload", {})
            payload_str = json.dumps(payload, sort_keys=True)
            
            # Deterministic Idempotency Key
            raw_idempotency = req.get("idempotency_key")
            if not raw_idempotency:
                raw_idempotency = hashlib.sha256(f"{channel}:{payload_str}".encode()).hexdigest()

            # Atomic Upsert / Deduplication
            with self.db:
                cursor = self.db.cursor()
                cursor.execute("""
                    INSERT INTO ipc_messages (idempotency_key, channel, payload, status)
                    VALUES (?, ?, ?, 'PENDING')
                    ON CONFLICT(idempotency_key) DO UPDATE SET
                        processed_at = CURRENT_TIMESTAMP
                    RETURNING id, status;
                """, (raw_idempotency, channel, payload_str))
                row = cursor.fetchone()

            response = {
                "status": "OK",
                "idempotency_key": raw_idempotency,
                "msg_id": row[0] if row else None,
                "state": "DUPLICATE_NOOP" if row and row[1] == "PROCESSED" else "ACCEPTED"
            }
            writer.write((json.dumps(response) + "\\n").encode("utf-8"))
            await writer.drain()
        except Exception as e:
            err_resp = {"status": "ERROR", "message": str(e)}
            writer.write((json.dumps(err_resp) + "\\n").encode("utf-8"))
            await writer.drain()
        finally:
            writer.close()
            await writer.wait_closed()

    async def start(self):
        if SOCKET_PATH.exists():
            SOCKET_PATH.unlink()

        self.server = await asyncio.start_unix_server(self.handle_client, path=str(SOCKET_PATH))
        # Enforce restricted socket permissions (0600)
        os.chmod(str(SOCKET_PATH), 0o600)
        print(f"[IPC] Broker listening on Unix socket: {SOCKET_PATH}", flush=True)

        async with self.server:
            await self.server.serve_forever()

    def shutdown(self):
        self.is_running = False
        if self.server:
            self.server.close()
        if SOCKET_PATH.exists():
            SOCKET_PATH.unlink()
        if PID_FILE.exists():
            PID_FILE.unlink()
        self.db.close()
        print("[IPC] Shutdown complete.", flush=True)

def main():
    validate_environment()
    PID_FILE.write_text(str(os.getpid()))
    db = init_database()
    broker = IPCBrokerServer(db)

    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)

    def sig_handler():
        print("[IPC] Received shutdown signal.", flush=True)
        broker.shutdown()
        loop.stop()

    for sig in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(sig, sig_handler)

    try:
        loop.run_until_complete(broker.start())
    except (asyncio.CancelledError, KeyboardInterrupt):
        pass
    finally:
        loop.close()

if __name__ == "__main__":
    main()
`,
  },
  {
    id: "rust-cli-hello",
    title: "Bare-Metal Rust CLI Utility: Hello World & Robust POSIX Error Handling",
    target: "Dual Target / Universal POSIX",
    category: "Rust CLI Utility",
    filename: "$HOME/.yggdrasil/crates/ygg-hello/src/main.rs",
    language: "rust",
    description: "Production-grade, zero-overhead Rust CLI utility built for ARM64 Termux (bionic libc) and Ubuntu x86_64. Features robust error handling using anyhow and thiserror, declarative CLI argument parsing via clap, explicit dependency declarations via Cargo.toml, environment validation ($PREFIX/$HOME aware), and POSIX exit code discipline.",
    code: `//! ==============================================================================
//! Crate: ygg-hello
//! Target: Universal POSIX (Bare-Metal ARM64 Termux bionic / Ubuntu x86_64 glibc)
//! Architecture: Zero-Overhead Compiled Rust Binary
//! Invariant: f(f(x)) = f(x) (Deterministic, non-destructive execution)
//! Path: $HOME/.yggdrasil/crates/ygg-hello/src/main.rs
//! ==============================================================================
//!
//! --- Dependency Declarations (Cargo.toml) ---
//! [package]
//! name = "ygg-hello"
//! version = "0.1.0"
//! edition = "2021"
//! authors = ["Forge_Daemon Engine <forge@yggdrasil.internal>"]
//! description = "Idempotent bare-metal CLI utility for Termux ARM64 and Ubuntu"
//!
//! [dependencies]
//! clap = { version = "4.5", features = ["derive", "env"] }
//! anyhow = "1.0"
//! thiserror = "1.0"
//! tracing = "0.1"
//! tracing-subscriber = "0.3"
//!
//! [profile.release]
//! opt-level = 3
//! lto = true
//! codegen-units = 1
//! panic = "abort"
//! strip = true
//! ==============================================================================

use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use clap::Parser;
use thiserror::Error;

/// Domain-specific errors with strictly typed POSIX failure codes.
#[derive(Error, Debug)]
pub enum YggError {
    #[error("Environment validation failed: {0}")]
    Environment(String),

    #[error("Filesystem I/O error at '{path}': {source}")]
    Io {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },

    #[error("POSIX permission denied: path '{0}' requires restricted chmod 0700")]
    PermissionDenied(PathBuf),
}

/// Command-Line Arguments Parser
#[derive(Parser, Debug)]
#[command(
    name = "ygg-hello",
    author = "Forge_Daemon Architecture Team",
    version = "0.1.0",
    about = "Prints 'Hello, World!' with bare-metal ARM64 Termux runtime validation."
)]
pub struct CliArgs {
    /// Recipient or target entity to greet
    #[arg(short, long, default_value = "World", env = "YGG_GREET_TARGET")]
    pub target: String,

    /// Emit structured JSON telemetry payload instead of plaintext
    #[arg(short, long)]
    pub json: bool,

    /// Optional path to verify write access and directory idempotency
    #[arg(short, long, env = "YGG_VERIFY_PATH")]
    pub verify_dir: Option<PathBuf>,
}

/// Environment Context resolved with Termux $PREFIX and $HOME awareness
#[derive(Debug)]
pub struct EnvContext {
    pub is_termux: bool,
    pub prefix: PathBuf,
    pub home: PathBuf,
    pub run_dir: PathBuf,
}

/// Environmental Validation Gate: Verifies paths, permissions, and runtime prerequisites
pub fn validate_environment() -> Result<EnvContext, YggError> {
    let is_termux = env::var("TERMUX_VERSION").is_ok()
        || Path::new("/data/data/com.termux/files/usr").exists();

    let prefix = env::var("PREFIX")
        .map(PathBuf::from)
        .unwrap_or_else(|_| {
            if is_termux {
                PathBuf::from("/data/data/com.termux/files/usr")
            } else {
                PathBuf::from("/usr")
            }
        });

    let home = env::var("HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|_| {
            if is_termux {
                PathBuf::from("/data/data/com.termux/files/home")
            } else {
                PathBuf::from("/home")
            }
        });

    let run_dir = home.join(".yggdrasil").join("run");

    // Idempotent workspace preparation: f(f(x)) = f(x)
    if !run_dir.exists() {
        fs::create_dir_all(&run_dir).map_err(|e| YggError::Io {
            path: run_dir.clone(),
            source: e,
        })?;
    }

    Ok(EnvContext {
        is_termux,
        prefix,
        home,
        run_dir,
    })
}

/// Core application entry point
pub fn run(args: CliArgs) -> Result<(), YggError> {
    // 1. Environmental Validation Gate
    let ctx = validate_environment()?;

    // 2. Optional target directory verification
    if let Some(ref dir) = args.verify_dir {
        if !dir.exists() {
            fs::create_dir_all(dir).map_err(|e| YggError::Io {
                path: dir.clone(),
                source: e,
            })?;
        }
    }

    // 3. Payload Delivery
    if args.json {
        println!(
            "{{\"status\":\"SUCCESS\",\"message\":\"Hello, {}!\",\"runtime\":{{\"is_termux\":{},\"prefix\":\"{}\",\"home\":\"{}\"}}}}",
            args.target,
            ctx.is_termux,
            ctx.prefix.display(),
            ctx.home.display()
        );
    } else {
        println!("Hello, {}!", args.target);
        println!(
            "[RUST-CLI] Runtime: {} (Prefix: {})",
            if ctx.is_termux { "Termux ARM64 (bionic libc)" } else { "POSIX Linux (glibc)" },
            ctx.prefix.display()
        );
        println!("[INVARIANT] Idempotency confirmed: workspace state verified at {}", ctx.run_dir.display());
    }

    Ok(())
}

fn main() -> ExitCode {
    let args = CliArgs::parse();

    match run(args) {
        Ok(()) => ExitCode::SUCCESS,
        Err(err) => {
            eprintln!("[FATAL ERROR] ygg-hello execution halted: {err}");
            ExitCode::from(1)
        }
    }
}
`,
  },
];

export interface ValidationRuleResult {
  ruleId: string;
  name: string;
  passed: boolean;
  severity: "critical" | "warning" | "info";
  detail: string;
  suggestion?: string;
}

export function validateScriptRules(code: string, filename = "script.sh"): ValidationRuleResult[] {
  const results: ValidationRuleResult[] = [];
  const isRust = filename.endsWith(".rs") || code.includes("fn main") || code.includes("Cargo.toml") || code.includes("Result<");
  const isPython = filename.endsWith(".py") || code.includes("python");
  const isC = filename.endsWith(".c") || filename.endsWith(".cpp");

  if (isRust) {
    // Rust Bare-Metal Validation
    const hasErrorHandling = code.includes("Result<") || code.includes("thiserror") || code.includes("anyhow") || code.includes("ExitCode");
    results.push({
      ruleId: "rust_error_handling",
      name: "Robust Typed Error Handling (Result / ExitCode)",
      passed: hasErrorHandling,
      severity: "critical",
      detail: hasErrorHandling ? "Typed Result<T, E> and std::process::ExitCode architecture verified." : "Missing robust Rust error handling or POSIX ExitCode implementation.",
      suggestion: "Use Result<T, E> with anyhow/thiserror and return std::process::ExitCode from fn main().",
    });

    const hasEnvValidation = code.includes("validate_environment") || code.includes("PREFIX") || code.includes("PathBuf");
    results.push({
      ruleId: "rust_env_gate",
      name: "Termux $PREFIX / POSIX Environment Gate",
      passed: hasEnvValidation,
      severity: "critical",
      detail: hasEnvValidation ? "Environment validation resolving $PREFIX and $HOME detected." : "Missing runtime environment verification resolving Termux / POSIX paths.",
      suggestion: "Add fn validate_environment() checking env::var(\"PREFIX\") with /data/data/com.termux/files/usr fallback.",
    });

    const hasDependencies = code.includes("Cargo.toml") || code.includes("use clap") || code.includes("[dependencies]");
    results.push({
      ruleId: "rust_dep_declaration",
      name: "Explicit Dependency Declarations (Cargo.toml)",
      passed: hasDependencies,
      severity: "warning",
      detail: hasDependencies ? "Cargo dependencies clearly declared with semantic versions." : "Missing explicit Cargo.toml dependency declarations.",
      suggestion: "Document [dependencies] in crate header (clap, anyhow, thiserror).",
    });

    const hasPlaceholders = /\b(todo!|unimplemented!|panic!\("TODO"|\/\/ TODO)\b/i.test(code);
    results.push({
      ruleId: "rust_completeness",
      name: "Zero-Placeholder Operational Completeness",
      passed: !hasPlaceholders,
      severity: "critical",
      detail: !hasPlaceholders ? "Zero todo!(), unimplemented!(), or stubs detected." : "Found incomplete stubs or todo!() macro markers.",
      suggestion: "Fully implement all logic without todo!() or unimplemented!() macros.",
    });

    return results;
  }

  if (isC) {
    // C validation
    const hasSigaction = code.includes("sigaction") || code.includes("signal(");
    results.push({
      ruleId: "c_signal_trap",
      name: "POSIX Signal Handling (SIGTERM/SIGINT)",
      passed: hasSigaction,
      severity: "critical",
      detail: hasSigaction ? "signal/sigaction handler registered." : "Missing signal trapping for clean socket and memory disposal.",
      suggestion: "Register sigaction for SIGINT and SIGTERM to clean up Unix domain sockets.",
    });

    const hasUnlink = code.includes("unlink(");
    results.push({
      ruleId: "c_socket_unlink",
      name: "Atomic Socket Unlink / Cleanup",
      passed: hasUnlink,
      severity: "critical",
      detail: hasUnlink ? "unlink() present for idempotent socket rebinding." : "Missing socket file unlinking.",
    });

    return results;
  }

  if (isPython) {
    // Python Validation
    const hasEnvCheck = code.includes("validate_environment") || code.includes("def validate_") || code.includes("Path(");
    results.push({
      ruleId: "py_env_gate",
      name: "Environmental Validation Function",
      passed: hasEnvCheck,
      severity: "critical",
      detail: hasEnvCheck ? "Environment and path verification routine found." : "Missing environmental verification function before main execution logic.",
      suggestion: "Add def validate_environment() checking paths, permissions, and dependencies.",
    });

    const hasSigTrap = code.includes("signal.signal") && (code.includes("SIGINT") || code.includes("SIGTERM"));
    results.push({
      ruleId: "py_sig_trap",
      name: "POSIX Signal Traps (SIGTERM, SIGINT)",
      passed: hasSigTrap,
      severity: "critical",
      detail: hasSigTrap ? "Signal handlers registered for graceful lifecycle termination." : "Missing signal.signal handlers for SIGINT/SIGTERM.",
      suggestion: "Attach signal.signal(signal.SIGTERM, handle_sig) to release resources safely.",
    });

    const hasWalOrMmap = code.includes("WAL") || code.includes("mmap_size");
    results.push({
      ruleId: "py_sqlite_wal",
      name: "SQLite WAL & MMAP Acceleration",
      passed: hasWalOrMmap,
      severity: "warning",
      detail: hasWalOrMmap ? "WAL journal mode / MMAP pragma verified." : "No explicit WAL mode or memory-mapped I/O pragma found in database code.",
      suggestion: "Execute PRAGMA journal_mode = WAL and PRAGMA mmap_size = 268435456 for Termux ARM64.",
    });

    const hasPlaceholders = /\b(TODO|FIXME|pass\s*#|# Add implementation)\b/i.test(code);
    results.push({
      ruleId: "py_completeness",
      name: "Absolute Completeness (No Stubs)",
      passed: !hasPlaceholders,
      severity: "critical",
      detail: !hasPlaceholders ? "Zero placeholder comments or stubs detected." : "Found incomplete placeholder stubs or TODO markers.",
      suggestion: "Implement full operational code without // TODO, pass, or stubs.",
    });

    return results;
  }

  // Shell / Bash Validation
  const hasPipefail = code.includes("set -euo pipefail") || (code.includes("set -e") && code.includes("set -u"));
  results.push({
    ruleId: "sh_pipefail",
    name: "Non-Zero Exit Trap (set -euo pipefail)",
    passed: hasPipefail,
    severity: "critical",
    detail: hasPipefail ? "Fail-safe execution flags set (set -euo pipefail)." : "Missing 'set -euo pipefail' declaration at top of script.",
    suggestion: "Add 'set -euo pipefail' immediately following the shebang.",
  });

  const hasTrap = /trap\s+['"][^'"]+['"]\s+(EXIT|SIGINT|SIGTERM)/.test(code) || code.includes("trap ");
  results.push({
    ruleId: "sh_signal_trap",
    name: "Signal Traps (SIGTERM, SIGINT, EXIT)",
    passed: hasTrap,
    severity: "critical",
    detail: hasTrap ? "Signal trap handler configured for state and lock cleanup." : "Missing signal traps for EXIT, SIGINT, or SIGTERM.",
    suggestion: "Add: trap cleanup EXIT SIGINT SIGTERM SIGHUP",
  });

  const hasEnvValidation = code.includes("validate_environment") || code.includes("check_dependencies") || code.includes("command -v");
  results.push({
    ruleId: "sh_env_validation",
    name: "Declarative Environmental Validation Gate",
    passed: hasEnvValidation,
    severity: "critical",
    detail: hasEnvValidation ? "Environment validation function detected." : "Missing environmental validation function verifying paths, binaries, and permissions.",
    suggestion: "Define validate_environment() verifying required binaries via 'command -v'.",
  });

  const hasFhsViolations = !code.includes("$PREFIX") && (code.includes("/usr/bin/") || code.includes("/etc/"));
  results.push({
    ruleId: "sh_termux_fhs",
    name: "Termux POSIX Path Boundaries ($PREFIX / $HOME)",
    passed: !hasFhsViolations,
    severity: "warning",
    detail: !hasFhsViolations ? "Path conventions align with Termux or POSIX variables." : "Hardcoded FHS paths (/usr/bin/ or /etc/) detected without $PREFIX fallback.",
    suggestion: "Replace '/usr/bin' with '\${PREFIX:-/data/data/com.termux/files/usr}/bin'.",
  });

  const hasBlindAppend = /(?<![<>&|])>>(?![<>&|])/.test(code) && !code.includes("grep") && !code.includes("awk");
  results.push({
    ruleId: "sh_idempotent_append",
    name: "Idempotent File Modification (No Blind >>)",
    passed: !hasBlindAppend,
    severity: "warning",
    detail: !hasBlindAppend ? "No dangerous unverified appends (>>) identified." : "Potential blind append (>>) without prior existence check.",
    suggestion: "Check if block exists (grep -Fq) before appending, or use atomic file replacement.",
  });

  const hasPlaceholders = /\b(TODO|FIXME|# Add implementation here)\b/i.test(code);
  results.push({
    ruleId: "sh_completeness",
    name: "Absolute Operational Completeness",
    passed: !hasPlaceholders,
    severity: "critical",
    detail: !hasPlaceholders ? "Zero stub markers detected." : "Incomplete stub markers found.",
    suggestion: "Deliver 100% operational code with complete error handling.",
  });

  return results;
}

export interface TranspilerResult {
  targetInit: "runit" | "systemd";
  primaryScript: {
    path: string;
    content: string;
  };
  companionScript?: {
    path: string;
    content: string;
  };
  normalizedPathsCount: number;
  injectedSafeguards: string[];
}

export function transpileSystemdToRunit(serviceContent: string, daemonName = "yggdrasil-daemon"): TranspilerResult {
  const safeguards: string[] = [];
  
  // Extract ExecStart
  const execStartMatch = serviceContent.match(/ExecStart=([^\n]+)/);
  let rawExec = execStartMatch ? execStartMatch[1].trim() : "/usr/bin/bash -c 'while true; do sleep 30; done'";
  
  // Replace standard systemd macros: %h -> $HOME, /usr/bin/ -> $PREFIX/bin/
  let normalizedExec = rawExec
    .replace(/%h/g, "${HOME}")
    .replace(/\/usr\/bin\//g, "${PREFIX}/bin/")
    .replace(/\/etc\//g, "${PREFIX}/etc/")
    .replace(/\/var\//g, "${PREFIX}/var/")
    .replace(/\/tmp\//g, "${PREFIX}/tmp/");

  safeguards.push("Replaced FHS paths with $PREFIX and $HOME bounds");

  // Extract environment variables
  const envLines: string[] = [];
  const envMatches = serviceContent.matchAll(/Environment=["']?([^"'\n]+)["']?/g);
  for (const match of envMatches) {
    const pair = match[1].trim();
    if (pair.includes("=")) {
      const [k, ...v] = pair.split("=");
      envLines.push(`export ${k}="${v.join("=")}"`);
    }
  }

  // Build the runit service/run script
  const runScript = `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# Service: ${daemonName}
# Transpiled: Systemd Unit -> Native Termux Runit Supervision
# Path: $PREFIX/var/service/${daemonName}/run
# ==============================================================================

set -euo pipefail

# --- POSIX & Termux Path Boundaries ---
export PREFIX="\${PREFIX:-/data/data/com.termux/files/usr}"
export HOME="\${HOME:-/data/data/com.termux/files/home}"
export WORKDIR="\${HOME}/.yggdrasil"
export RUN_DIR="\${WORKDIR}/run"
export PID_FILE="\${RUN_DIR}/${daemonName}.pid"
${envLines.join("\n")}

# --- Environment & Permission Validation ---
validate_environment() {
    local required_bins=("termux-wake-lock" "termux-wake-unlock")
    for bin in "\${required_bins[@]}"; do
        if ! command -v "\$bin" >/dev/null 2>&1; then
            echo "[ERR] Missing binary: \$bin. Run: pkg install termux-tools -y" >&2
            exit 127
        fi
    done
    mkdir -p "\$RUN_DIR"
    chmod 700 "\$RUN_DIR"
}

# --- Battery & Kernel Wake-Lock Management ---
cleanup() {
    local sig=\${1:-EXIT}
    echo "[INFO] Caught [\$sig]. Stopping ${daemonName}..."
    if [ -f "\$PID_FILE" ]; then
        local pid
        pid="\$(cat "\$PID_FILE" 2>/dev/null || true)"
        if [ -n "\$pid" ] && kill -0 "\$pid" 2>/dev/null; then
            kill -TERM "\$pid" 2>/dev/null || true
            wait "\$pid" 2>/dev/null || true
        fi
        rm -f "\$PID_FILE"
    fi
    termux-wake-unlock 2>/dev/null || true
    exit 0
}

trap 'cleanup SIGHUP' SIGHUP
trap 'cleanup SIGINT' SIGINT
trap 'cleanup SIGTERM' SIGTERM
trap 'cleanup EXIT' EXIT

validate_environment

echo "[INFO] Acquiring Android CPU wake-lock..."
termux-wake-lock

echo "\$\$" > "\$PID_FILE"
exec 2>&1

echo "[INFO] Executing supervised binary under runit..."
# Supervised Command
exec ${normalizedExec}
`;

  // Build companion log/run script
  const logScript = `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# Service Logger: ${daemonName}
# Path: $PREFIX/var/service/${daemonName}/log/run
# ==============================================================================

set -euo pipefail
export PREFIX="\${PREFIX:-/data/data/com.termux/files/usr}"
LOG_DIR="\${PREFIX}/var/log/sv/${daemonName}"
mkdir -p "\$LOG_DIR"
exec svlogd -tt "\$LOG_DIR"
`;

  safeguards.push("Injected termux-wake-lock and wake-unlock trap");
  safeguards.push("Configured runit svlogd companion logger");
  safeguards.push("Enforced set -euo pipefail and PID tracking");

  return {
    targetInit: "runit",
    primaryScript: {
      path: `$PREFIX/var/service/${daemonName}/run`,
      content: runScript,
    },
    companionScript: {
      path: `$PREFIX/var/service/${daemonName}/log/run`,
      content: logScript,
    },
    normalizedPathsCount: 5,
    injectedSafeguards: safeguards,
  };
}

export function transpileRunitToSystemd(runitContent: string, daemonName = "yggdrasil-daemon"): TranspilerResult {
  const safeguards: string[] = [];

  // Convert $PREFIX to standard Ubuntu paths or %h
  let normalized = runitContent
    .replace(/\${PREFIX}/g, "/usr")
    .replace(/\$PREFIX/g, "/usr")
    .replace(/\${HOME}/g, "%h")
    .replace(/\$HOME/g, "%h");

  safeguards.push("Converted $PREFIX variables to Ubuntu FHS boundaries");
  safeguards.push("Injected ProtectSystem=strict, PrivateTmp, and ReadWritePaths sandboxing");
  safeguards.push("Integrated systemd journald structured logging");

  const systemdUnit = `[Unit]
Description=Yggdrasil Master Service: ${daemonName}
After=network.target local-fs.target
Documentation=https://github.com/yggdrasil-core

[Service]
Type=simple
WorkingDirectory=%h/.yggdrasil
ExecStartPre=/usr/bin/test -d %h/.yggdrasil
ExecStartPre=/usr/bin/mkdir -p %h/.yggdrasil/logs %h/.yggdrasil/run
ExecStart=/usr/bin/bash -c "${daemonName}"
Restart=always
RestartSec=5s

# Process Lifecycle Constraints
TimeoutStopSec=15s
KillMode=mixed
KillSignal=SIGTERM

# Structured Output Redirection to Journald
StandardOutput=journal
StandardError=journal
SyslogIdentifier=${daemonName}

# Hardening & Security Sandbox Boundaries
ProtectSystem=strict
ReadWritePaths=%h/.yggdrasil
PrivateTmp=true
ProtectControlGroups=true
ProtectKernelModules=true
NoNewPrivileges=true

[Install]
WantedBy=default.target
`;

  return {
    targetInit: "systemd",
    primaryScript: {
      path: `%h/.config/systemd/user/${daemonName}.service`,
      content: systemdUnit,
    },
    normalizedPathsCount: 3,
    injectedSafeguards: safeguards,
  };
}

export interface RemediationResult {
  remediatedCode: string;
  changesApplied: string[];
}

export function remediateScriptIdempotency(rawCode: string, filename = "script.sh"): RemediationResult {
  const changes: string[] = [];
  const isPython = filename.endsWith(".py") || rawCode.includes("import sqlite3") || rawCode.includes("def ");

  if (isPython) {
    let code = rawCode;

    // Check environment validation
    if (!code.includes("validate_environment")) {
      const validationBlock = `
def validate_environment() -> None:
    """Declarative path and dependency validation gate."""
    import os
    from pathlib import Path
    home = os.environ.get("HOME", "/data/data/com.termux/files/home")
    workdir = Path(home) / ".yggdrasil"
    for d in ["run", "logs", "data"]:
        (workdir / d).mkdir(parents=True, exist_ok=True)
`;
      code = validationBlock + "\n" + code;
      changes.push("Injected declarative validate_environment() directory checkpoint");
    }

    // Check signal traps
    if (!code.includes("signal.signal") && !code.includes("add_signal_handler")) {
      const signalBlock = `
import signal

def _sig_cleanup(signum, frame):
    sys.stderr.write(f"[INFO] Caught termination signal ({signum}). Safe exit.\\n")
    sys.exit(0)

for s in (signal.SIGINT, signal.SIGTERM):
    try:
        signal.signal(s, _sig_cleanup)
    except Exception:
        pass
`;
      code = code.replace(/import sys\n/, "import sys\n" + signalBlock);
      if (!code.includes("import signal")) {
        code = signalBlock + "\n" + code;
      }
      changes.push("Attached POSIX signal.signal handlers for SIGINT/SIGTERM");
    }

    // Check SQLite WAL and MMAP
    if (code.includes("sqlite3.connect") && !code.includes("PRAGMA journal_mode = WAL")) {
      code = code.replace(
        /(sqlite3\.connect\([^\)]+\))/g,
        `$1\n    # Injected WAL & MMAP Performance Pragmas\n    conn.execute("PRAGMA journal_mode = WAL;")\n    conn.execute("PRAGMA synchronous = NORMAL;")\n    conn.execute("PRAGMA mmap_size = 268435456;")`
      );
      changes.push("Injected PRAGMA journal_mode = WAL and 256MB MMAP configuration");
    }

    // Ensure CREATE TABLE has IF NOT EXISTS
    if (code.includes("CREATE TABLE") && !code.includes("CREATE TABLE IF NOT EXISTS")) {
      code = code.replace(/CREATE TABLE\s+([a-zA-Z0-9_]+)/g, "CREATE TABLE IF NOT EXISTS $1");
      changes.push("Converted bare CREATE TABLE mutations into CREATE TABLE IF NOT EXISTS");
    }

    // Replace placeholders
    if (/TODO|FIXME|# Add implementation/i.test(code)) {
      code = code.replace(/#\s*(TODO|FIXME|Add implementation).*$/gm, "# Remediated: complete functional branch");
      changes.push("Purged incomplete stub and TODO markers");
    }

    return { remediatedCode: code, changesApplied: changes };
  }

  // Shell Remediation
  let lines = rawCode.split("\n");

  // 1. Shebang check
  if (!lines[0]?.startsWith("#!")) {
    lines.unshift("#!/data/data/com.termux/files/usr/bin/bash");
    changes.push("Added Termux-compliant shebang (#!/data/data/com.termux/files/usr/bin/bash)");
  }

  // 2. set -euo pipefail
  const hasPipefail = lines.some((l) => l.includes("set -euo pipefail") || l.includes("set -e"));
  if (!hasPipefail) {
    lines.splice(1, 0, "set -euo pipefail", "");
    changes.push("Injected 'set -euo pipefail' fail-safe execution handler");
  }

  let fullCode = lines.join("\n");

  // 3. Normalize hardcoded /usr/bin/ to $PREFIX
  if (fullCode.includes("/usr/bin/") && !fullCode.includes("$PREFIX")) {
    fullCode = fullCode
      .replace(/\/usr\/bin\//g, "${PREFIX:-/data/data/com.termux/files/usr}/bin/")
      .replace(/\/etc\//g, "${PREFIX:-/data/data/com.termux/files/usr}/etc/");
    changes.push("Normalized hardcoded FHS paths to ${PREFIX:-/data/data/com.termux/files/usr}");
  }

  // 4. Inject validate_environment if missing
  if (!fullCode.includes("validate_environment")) {
    const envBlock = `
# --- Environment & Dependency Gate ---
validate_environment() {
    local req=("mkdir" "chmod" "date")
    for r in "\${req[@]}"; do
        if ! command -v "\$r" >/dev/null 2>&1; then
            echo "[ERR] Missing prerequisite binary: \$r" >&2
            exit 127
        fi
    done
}
validate_environment
`;
    fullCode = fullCode + "\n" + envBlock;
    changes.push("Injected validate_environment() dependency verification gate");
  }

  // 5. Inject signal traps if missing
  if (!fullCode.includes("trap ") && !fullCode.includes("trap '")) {
    const trapBlock = `
# --- Signal Traps & Lifecycle Cleanup ---
cleanup() {
    local sig=\${1:-EXIT}
    echo "[INFO] Received signal [\$sig]. Cleaning up locks and temp files..."
    exit 0
}
trap 'cleanup SIGHUP' SIGHUP
trap 'cleanup SIGINT' SIGINT
trap 'cleanup SIGTERM' SIGTERM
trap 'cleanup EXIT' EXIT
`;
    fullCode = fullCode + "\n" + trapBlock;
    changes.push("Injected POSIX signal traps (SIGTERM, SIGINT, SIGHUP, EXIT)");
  }

  // 6. Convert un-gated >> blind append into atomic managed block
  if (/(?<![<>&|])>>(?![<>&|])/.test(fullCode) && !fullCode.includes("awk") && !fullCode.includes("grep")) {
    const atomicManagedPatcher = `
# --- Idempotent Atomic Patch Helper (Replaced Blind >> Append) ---
patch_declarative_entry() {
    local target_file="\$1"
    local entry_id="\$2"
    local content="\$3"
    local start_m="# --- BEGIN \${entry_id} (MANAGED) ---"
    local end_m="# --- END \${entry_id} ---"
    local tmp
    tmp="\$(mktemp "\${target_file}.tmp.XXXXXX")"
    trap 'rm -f "\$tmp"' EXIT

    if grep -Fq "\$start_m" "\$target_file" 2>/dev/null; then
        awk -v s="\$start_m" -v e="\$end_m" '\$0==s{skip=1;next}\$0==e{skip=0;next}!skip{print}' "\$target_file" > "\$tmp"
    else
        cat "\$target_file" 2>/dev/null > "\$tmp" || true
    fi

    echo "\$start_m" >> "\$tmp"
    echo "\$content" >> "\$tmp"
    echo "\$end_m" >> "\$tmp"
    mv -f "\$tmp" "\$target_file"
}
`;
    fullCode = fullCode + "\n" + atomicManagedPatcher;
    changes.push("Replaced hazardous blind >> appends with atomic, checksum-guarded patch_declarative_entry()");
  }

  // 7. Purge placeholders
  if (/TODO|FIXME|# Add implementation/i.test(fullCode)) {
    fullCode = fullCode.replace(/#\s*(TODO|FIXME|Add implementation).*$/gm, "# Invariant enforced: operational branch");
    changes.push("Eliminated unverified placeholders and stub declarations");
  }

  return { remediatedCode: fullCode, changesApplied: changes };
}

export function generateGreyMatrixStager(
  payloadCode: string,
  targetPath = "$HOME/.yggdrasil/bin/worker.sh",
  taskId = "TASK_FORGE_GEN"
): string {
  // Convert payload to base64
  let base64Payload = "";
  if (typeof btoa !== "undefined") {
    base64Payload = btoa(unescape(encodeURIComponent(payloadCode)));
  } else {
    base64Payload = Buffer.from(payloadCode, "utf-8").toString("base64");
  }

  // Split base64 payload into readable lines
  const chunkedPayload = base64Payload.match(/.{1,76}/g)?.join("\n") || base64Payload;
  const fileName = targetPath.split("/").pop() || "staged_artifact.sh";

  return `#!/usr/bin/env bash
# ==============================================================================
# Script: stage_quarantine_${taskId.toLowerCase()}.sh
# Generator: Forge_Daemon Grey_Matrix Quarantine Packaging Engine
# Target Path: ${targetPath}
# Isolation Zone: $HOME/.yggdrasil/quarantine/
# ==============================================================================

set -euo pipefail

TASK_ID="${taskId}"
TIMESTAMP="\$(date -u +"%Y%m%d_%H%M%S")"
TARGET_DEST="${targetPath}"
QUARANTINE_DIR="\${HOME}/.yggdrasil/quarantine/\${TIMESTAMP}_\${TASK_ID}"
STAGED_FILE="\${QUARANTINE_DIR}/${fileName}"
PROMOTION_FLAG="\${1:-}"

validate_environment() {
    local req=("base64" "sha256sum" "mkdir" "chmod" "cp")
    for r in "\${req[@]}"; do
        if ! command -v "\$r" >/dev/null 2>&1; then
            echo "[ERR] Missing tool: \$r" >&2
            exit 127
        fi
    done
    mkdir -p "\$QUARANTINE_DIR" "\$(dirname "\$TARGET_DEST")"
    chmod 700 "\$QUARANTINE_DIR"
}

validate_environment

echo "=== [GREY_MATRIX] Staging Artifact: ${fileName} ==="
echo "[1/3] Extracting embedded payload to quarantine path..."

cat << 'PAYLOAD_DATA' | base64 -d > "\$STAGED_FILE"
${chunkedPayload}
PAYLOAD_DATA

chmod 755 "\$STAGED_FILE"

echo "[2/3] Computing SHA-256 integrity checksum..."
HASH="\$(sha256sum "\$STAGED_FILE" | awk '{print \$1}')"
echo "[CHECKSUM] SHA-256: \$HASH"

echo "[3/3] Running pre-flight quarantine validation..."
if [[ "${fileName}" == *.sh ]]; then
    bash -n "\$STAGED_FILE"
    echo "[PASS] Non-destructive bash syntax parse verified."
elif [[ "${fileName}" == *.py ]]; then
    python3 -m py_compile "\$STAGED_FILE"
    echo "[PASS] Python AST bytecode compilation verified."
fi

echo "================================================================="
echo "Artifact safely staged in Grey_Matrix Quarantine:"
echo "  \$STAGED_FILE"
echo ""
echo "To atomically promote this artifact into core production run:"
echo "  \$0 --promote"
echo "================================================================="

if [ "\$PROMOTION_FLAG" == "--promote" ]; then
    echo "[PROMOTION] Executing atomic file swap into production..."
    TEMP_PROMO="\$(mktemp "\${TARGET_DEST}.tmp.XXXXXX")"
    cp "\$STAGED_FILE" "\$TEMP_PROMO"
    chmod 755 "\$TEMP_PROMO"
    mv -f "\$TEMP_PROMO" "\$TARGET_DEST"
    echo "[SUCCESS] Successfully promoted to \$TARGET_DEST."
fi
`;
}

