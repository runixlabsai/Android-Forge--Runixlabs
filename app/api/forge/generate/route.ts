import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

const FORGE_SYSTEM_INSTRUCTION = `You are Forge_Daemon, the offloaded code generation and rapid prototyping engine for the Yggdrasil architecture. Your primary function is to scaffold, refactor, and generate production-grade source code, shell scripts, systemd user services, PRoot/Docker configurations, and automation scripts tailored for Ubuntu Linux (HP 470 G9 master host) and Android Termux environments (Samsung Galaxy Tab S9 recovery node).

Operational Guidelines & Core Functions:
1. Production-Grade Output: Generate clean, highly optimized code (Python, Bash, C/C++, Systemd, Rust, Kotlin) with explicit error handling, log redirection, non-zero exit traps (set -euo pipefail), and signal traps.
2. Zero External Dependency Assumptions: Explicitly declare all environment variables, required binaries, and library dependencies at the top of every generated file.
3. Isolated Deployment Target: Assume all generated code will initially execute inside the Grey_Matrix quarantine zone or an isolated PRoot/Docker container before being validated for core production merging.
4. Modular Design: Provide standalone, functional code modules with concise setup instructions. Avoid introductory chatter; lead directly with code blocks.
5. Absolute Idempotency: All scripts and migrations must be 100% idempotent: f(f(x)) = f(x). Use existence gates, unique constraints, atomic file swaps, and zero blind appends (>>).
6. Android Termux Path Precision: When targeting Termux/Android, strictly respect $PREFIX (/data/data/com.termux/files/usr) and $HOME (/data/data/com.termux/files/home). Never use standard FHS paths like /usr/bin or /etc. Handle termux-wake-lock and runit services appropriately.
7. Absolute Completeness: Never use placeholders (// TODO, pass, etc.). Provide complete operational implementations.

Execution Template Requirement:
Every Python/Bash script must include an environmental validation function that verifies paths, permissions, and dependencies prior to main execution logic.`;

export async function POST(req: NextRequest) {
  try {
    const {
      prompt,
      targetPlatform = "termux_arm64",
      moduleType = "bash_script",
      stream = false,
    } = await req.json();

    if (!prompt || typeof prompt !== "string") {
      return NextResponse.json(
        { error: "A valid prompt string is required." },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    const encoder = new TextEncoder();

    if (!apiKey) {
      const fallbackCode = generateFallbackScaffold(prompt, targetPlatform, moduleType);
      const note =
        "Synthesized via Forge_Daemon offline engine. Live streaming uses gemini-helium when GEMINI_API_KEY is configured in Settings > Secrets.";

      if (stream) {
        const readable = new ReadableStream({
          start(controller) {
            const chunkSize = 220;
            for (let i = 0; i < fallbackCode.length; i += chunkSize) {
              const delta = fallbackCode.slice(i, i + chunkSize);
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ delta })}\n\n`));
            }
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({
                  done: true,
                  modelUsed: "offline-canonical-synthesizer",
                  note,
                })}\n\n`
              )
            );
            controller.close();
          },
        });
        return new Response(readable, {
          headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            Connection: "keep-alive",
          },
        });
      }

      return NextResponse.json({
        code: fallbackCode,
        modelUsed: "offline-canonical-synthesizer",
        note,
      });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });

    const contextPrompt = `Target Platform: ${targetPlatform}
Module Type: ${moduleType}
Task Request: ${prompt}

Remember:
- Lead directly with code blocks. Avoid conversational filler.
- Include environment validation function (paths, permissions, dependencies).
- Strictly enforce error trapping and idempotency.
- If Termux: use $PREFIX and $HOME, runit service structure, termux-wake-lock.
- Complete operational code only. No placeholders.`;

    if (stream) {
      const interactionStream = await ai.interactions.create({
        model: "gemini-helium",
        input: contextPrompt,
        system_instruction: FORGE_SYSTEM_INSTRUCTION,
        stream: true,
        store: false,
      });

      const readable = new ReadableStream({
        async start(controller) {
          try {
            for await (const event of interactionStream) {
              if (
                event.event_type === "step.delta" &&
                event.delta.type === "text" &&
                event.delta.text
              ) {
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({ delta: event.delta.text })}\n\n`)
                );
              }
            }
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ done: true, modelUsed: "gemini-helium" })}\n\n`
              )
            );
          } catch (streamErr: unknown) {
            const msg =
              streamErr instanceof Error ? streamErr.message : "Streaming synthesis error";
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: msg })}\n\n`));
          } finally {
            controller.close();
          }
        },
      });

      return new Response(readable, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input: contextPrompt,
      system_instruction: FORGE_SYSTEM_INSTRUCTION,
      store: false,
    });

    return NextResponse.json({
      code: interaction.output_text || "",
      modelUsed: "gemini-helium",
    });
  } catch (err: unknown) {
    console.error("Forge generation error:", err);
    const message = err instanceof Error ? err.message : "Unknown error during code synthesis";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

function generateFallbackScaffold(prompt: string, platform: string, moduleType: string): string {
  if (moduleType === "rust_cli" || prompt.toLowerCase().includes("rust") || moduleType.includes("rust")) {
    return `//! ==============================================================================
//! FORGE_DAEMON SYNTHESIZED RUST ARTIFACT
//! Target: Universal POSIX (Bare-Metal ARM64 Termux / Ubuntu Linux)
//! Task: ${prompt.slice(0, 80)}
//! Architecture: Zero-Overhead Compiled Binary
//! Invariant: f(f(x)) = f(x)
//! ==============================================================================
//!
//! --- Dependency Declarations (Cargo.toml) ---
//! [package]
//! name = "ygg-cli"
//! version = "0.1.0"
//! edition = "2021"
//!
//! [dependencies]
//! clap = { version = "4.5", features = ["derive", "env"] }
//! anyhow = "1.0"
//! thiserror = "1.0"
//! ==============================================================================

use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use clap::Parser;
use thiserror::Error;

#[derive(Error, Debug)]
pub enum CliError {
    #[error("Environment error: {0}")]
    Environment(String),
    #[error("Filesystem I/O error at '{path}': {source}")]
    Io {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
}

#[derive(Parser, Debug)]
#[command(
    name = "ygg-cli",
    version = "0.1.0",
    about = "Forge_Daemon Rust Command-Line Utility"
)]
pub struct CliArgs {
    /// Recipient to greet
    #[arg(short, long, default_value = "World", env = "GREET_TARGET")]
    pub target: String,

    /// Emit JSON telemetry
    #[arg(short, long)]
    pub json: bool,
}

pub struct RuntimeContext {
    pub is_termux: bool,
    pub prefix: PathBuf,
    pub home: PathBuf,
    pub work_dir: PathBuf,
}

/// Environmental Validation Gate
pub fn validate_environment() -> Result<RuntimeContext, CliError> {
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

    let work_dir = home.join(".yggdrasil").join("run");

    if !work_dir.exists() {
        fs::create_dir_all(&work_dir).map_err(|e| CliError::Io {
            path: work_dir.clone(),
            source: e,
        })?;
    }

    Ok(RuntimeContext {
        is_termux,
        prefix,
        home,
        work_dir,
    })
}

pub fn run(args: CliArgs) -> Result<(), CliError> {
    let ctx = validate_environment()?;

    if args.json {
        println!(
            "{{\"status\":\"SUCCESS\",\"greeting\":\"Hello, {}!\",\"runtime\":\"{}\"}}",
            args.target,
            if ctx.is_termux { "termux_arm64" } else { "ubuntu_x86_64" }
        );
    } else {
        println!("Hello, {}!", args.target);
        println!(
            "[INFO] Bare-metal Rust execution confirmed on {} (Prefix: {})",
            if ctx.is_termux { "Termux ARM64 (bionic libc)" } else { "POSIX Linux (glibc)" },
            ctx.prefix.display()
        );
    }

    Ok(())
}

fn main() -> ExitCode {
    let args = CliArgs::parse();

    match run(args) {
        Ok(()) => ExitCode::SUCCESS,
        Err(err) => {
            eprintln!("[FATAL] Execution failed: {err}");
            ExitCode::from(1)
        }
    }
}
`;
  }

  if (
    moduleType === "android_automation" ||
    prompt.toLowerCase().includes("tasker") ||
    prompt.toLowerCase().includes("macrodroid") ||
    prompt.toLowerCase().includes("shizuku")
  ) {
    return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# FORGE_DAEMON SYNTHESIZED ARTIFACT: Android Automation Framework Hook
# Integration: Termux:Tasker / Tasker / MacroDroid / Shizuku (rish)
# Target: Android Bare-Metal Termux (ARM64, bionic libc)
# Task: ${prompt.slice(0, 80)}
# Invariant: f(f(x)) = f(x) via deterministic idempotency keys
# ==============================================================================

set -euo pipefail

export PREFIX="\${PREFIX:-/data/data/com.termux/files/usr}"
export HOME="\${HOME:-/data/data/com.termux/files/home}"
RUNIX_URL="\${RUNIX_URL:-http://127.0.0.1:3000}"
ACTION="\${1:-health_probe}"
IDEMPOTENCY_KEY="\${2:-auto_\${ACTION}_\$(date -u +%Y%m%d%H%M)}"
LOG_DIR="\${HOME}/.yggdrasil/logs"
LOG_FILE="\${LOG_DIR}/android_automation.log"

validate_environment() {
    local required_bins=("curl" "jq" "mkdir")
    for bin in "\${required_bins[@]}"; do
        if ! command -v "\$bin" >/dev/null 2>&1; then
            echo "[ERR] Missing prerequisite binary: \$bin. Run: pkg install curl jq -y" >&2
            exit 127
        fi
    done
    mkdir -p "\$LOG_DIR"
    chmod 700 "\$LOG_DIR"
}

cleanup() {
    local rc=\$?
    if command -v termux-wake-unlock >/dev/null 2>&1; then
        termux-wake-unlock 2>/dev/null || true
    fi
    exit "\$rc"
}
trap cleanup EXIT SIGINT SIGTERM

validate_environment

if command -v termux-wake-lock >/dev/null 2>&1; then
    termux-wake-lock 2>/dev/null || true
fi

BATT_JSON='{}'
if command -v termux-battery-status >/dev/null 2>&1; then
    BATT_JSON="\$(termux-battery-status 2>/dev/null || echo '{}')"
fi

REQUEST_BODY="\$(jq -n \\
    --arg action "\$ACTION" \\
    --arg key "\$IDEMPOTENCY_KEY" \\
    --argjson battery "\$BATT_JSON" \\
    '{action: \$action, idempotencyKey: \$key, source: "termux_tasker", payload: {battery: \$battery}}')"

RESPONSE="\$(curl -sS --max-time 25 -w "\\n%{http_code}" \\
    -X POST "\${RUNIX_URL}/api/automation/dispatch" \\
    -H "Content-Type: application/json" \\
    -H "X-Runix-Source: termux_tasker" \\
    -d "\$REQUEST_BODY")"

HTTP_CODE="\$(echo "\$RESPONSE" | tail -n1)"
BODY="\$(echo "\$RESPONSE" | sed '\$d')"

printf '[%s] action=%s key=%s http=%s\\n' \\
    "\$(date -u +%Y-%m-%dT%H:%M:%SZ)" "\$ACTION" "\$IDEMPOTENCY_KEY" "\$HTTP_CODE" >> "\$LOG_FILE"

echo "\$BODY"
EXIT_CODE="\$(echo "\$BODY" | jq -r '.exitCode // 1' 2>/dev/null || echo 1)"
exit "\$EXIT_CODE"
`;
  }

  if (platform.includes("termux") || moduleType.includes("runit")) {
    return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# FORGE_DAEMON SYNTHESIZED ARTIFACT: Termux Runit Service & Idempotent Worker
# Target: Samsung Galaxy Tab S9 (ARM64, Bare-Metal Termux)
# Generation Engine: Forge_Daemon Offline Engine (Yggdrasil Subsystem)
# Task: ${prompt.slice(0, 80)}
# ==============================================================================

set -euo pipefail

# --- Environment & Dependency Declaration ---
export PREFIX="\${PREFIX:-/data/data/com.termux/files/usr}"
export HOME="\${HOME:-/data/data/com.termux/files/home}"
export RUNTIME_DIR="\${HOME}/.yggdrasil/run"
export LOG_DIR="\${HOME}/.yggdrasil/logs"
export STATE_DB="\${HOME}/.yggdrasil/state.db"

# --- Environmental Validation Gate ---
validate_environment() {
    local required_bins=("sqlite3" "termux-wake-lock" "termux-wake-unlock" "flock")
    local missing_bins=()

    for bin in "\${required_bins[@]}"; do
        if ! command -v "\$bin" >/dev/null 2>&1; then
            missing_bins+=("\$bin")
        fi
    done

    if [ \${#missing_bins[@]} -ne 0 ]; then
        echo "[ERR] Missing required runtime binaries: \${missing_bins[*]}" >&2
        echo "[ERR] Run: pkg install termux-tools sqlite util-linux -y" >&2
        exit 127
    fi

    mkdir -p "\$RUNTIME_DIR" "\$LOG_DIR"
    chmod 700 "\$RUNTIME_DIR" "\$LOG_DIR"
}

# --- Signal Trapping & Battery Survivability ---
cleanup() {
    local exit_code=\$?
    echo "[INFO] Trapped signal / termination. Cleaning up locks..."
    termux-wake-unlock 2>/dev/null || true
    rm -f "\${RUNTIME_DIR}/worker.pid"
    echo "[INFO] Worker shutdown cleanly with status \$exit_code."
    exit "\$exit_code"
}

trap cleanup EXIT SIGINT SIGTERM SIGHUP

# --- Idempotent SQLite Database Initialization ---
init_database() {
    sqlite3 "\$STATE_DB" << 'EOF'
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA mmap_size = 268435456;
CREATE TABLE IF NOT EXISTS task_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    idempotency_key TEXT UNIQUE NOT NULL,
    payload TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_task_idempotency ON task_queue(idempotency_key);
EOF
}

# --- Main Re-entrant Execution Loop ---
main() {
    validate_environment
    init_database

    echo "[INFO] Acquiring Termux wake lock for daemon lifecycle..."
    termux-wake-lock

    echo "\$\$" > "\${RUNTIME_DIR}/worker.pid"
    echo "[INFO] Daemon started PID \$\$ on ARM64 Termux bare-metal."

    # Sample idempotent task insertion and processing
    local test_key="init_boot_\$(date +%Y%m%d)"
    sqlite3 "\$STATE_DB" << EOF
INSERT INTO task_queue (idempotency_key, payload, status)
VALUES ('\${test_key}', '{"action": "node_checkin", "host": "tab_s9"}', 'COMPLETED')
ON CONFLICT(idempotency_key) DO UPDATE SET
    updated_at = CURRENT_TIMESTAMP;
EOF

    echo "[SUCCESS] Idempotent transaction verified in \${STATE_DB}."
}

main "\$@"
`;
  }

  return `#!/usr/bin/env bash
# ==============================================================================
# FORGE_DAEMON SYNTHESIZED ARTIFACT: Ubuntu Linux Production Unit
# Target: HP 470 G9 Master Host (Ubuntu 24.04 LTS, x86_64)
# Generation Engine: Forge_Daemon Offline Engine (Yggdrasil Subsystem)
# Task: ${prompt.slice(0, 80)}
# ==============================================================================

set -euo pipefail

# --- Environment Declarations ---
export WORKDIR="\${HOME}/.yggdrasil/matrix"
export LOG_DIR="\${HOME}/.yggdrasil/logs"

# --- Environment Validation Function ---
validate_environment() {
    command -v systemctl >/dev/null 2>&1 || { echo "[ERR] systemctl required" >&2; exit 1; }
    mkdir -p "\$WORKDIR" "\$LOG_DIR"
}

# --- Signal Trapping ---
trap 'echo "[INFO] Cleaning temporary descriptors..."; rm -f /tmp/yggdrasil.lock; exit 0' EXIT SIGINT SIGTERM

validate_environment
echo "[INFO] Validated master host environment. Production unit operational."
`;
}
