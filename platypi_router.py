#!/usr/bin/env python3
"""
PlatyPi Lightweight Hybrid AI Router, Standby Model Vault & Gotchi CLI Copilot
=================================================================================
Runs directly from your portable USB flash drive (Python 3.9+ stdlib only — no pip install).

Dual-Model Standby Vault ("Both installed, laying in wait until the right one wakes"):
  - Slot 1 (edge-4b) : Gemma 4 (E4B) / Qwen 3.5 (4B) Q4_K_M (~5.0 GB on disk, 0 MB RAM dormant)
    -> Auto-wakes on 8GB Raspberry Pi 5 (ARM64) & Kali/Parrot laptops with -t 4 -c 4096 -b 256 (no --mlock).
  - Slot 2 (gpu-14b) : Qwen 3.5 (27B) / Qwen 3 (14B) Q4_K_M (~16.5 GB / ~9.0 GB on disk, 0 MB RAM dormant)
    -> Auto-wakes on Windows/Linux Vulkan GPU PCs with -ngl 99 -c 16384.
  Only ONE model occupies RAM/VRAM at a time; the other lays in wait at 0 MB RAM until woken.

Gotchi AI Actors (The Faces & Voices of PlatyPi AI):
  - Platygotchi : RF, Wi-Fi, Nmap XML & Wireshark packet actor
  - Koalagotchi : Bluetooth BLE, GATT UUID & audio diagnostics actor
  - Gatorgotchi : Defense, workstation hardening & JSON/DuckyScript payload actor

Usage on USB drive:
  python platypi_router.py                  # Start HTTP hybrid router & standby vault on 127.0.0.1:4000
  python platypi_router.py --cli            # Interactive Gotchi AI terminal copilot
  python platypi_router.py --env            # Print detected OS, standby models & defensive tools
  python platypi_router.py --ask "prompt"   # One-shot routed query
"""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse
import argparse
import atexit
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request

SENSITIVE_PATTERNS = [
    (
        re.compile(r"\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})\b"),
        "Private RFC1918 IP detected",
        "[REDACTED_IP]",
        "Private IP",
    ),
    (
        re.compile(r"\b(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}\b", re.I),
        "Hardware MAC / BSSID detected",
        "[REDACTED_MAC]",
        "MAC/BSSID",
    ),
    (
        re.compile(r"\b[a-z0-9-]+\.(?:local|internal|corp|lan|home\.arpa)\b", re.I),
        "Internal private hostname detected",
        "[REDACTED_HOST]",
        "Internal Host",
    ),
    (
        re.compile(r"\b(?:bearer\s+[a-z0-9._-]{16,}|api[_-]?key\s*[:=]\s*\S+|password\s*[:=]\s*\S+)\b", re.I),
        "Potential credential or token detected",
        "[REDACTED_SECRET]",
        "Credential/Token",
    ),
]

SCOPE_SENSITIVE_RX = re.compile(
    r"\b(?:client\s+subnet|internal\s+target|confidential|private\s+pcap|sensitive\s+target|air-?gapped|local\s+only)\b",
    re.I,
)

HEAVY_PATTERNS = [
    re.compile(r"\b(?:multi-?step|architecture|threat\s*model|incident\s*response|full\s+audit|comprehensive|deep\s+analysis|correlate|synthesize|synthesis|playbook|parser|decoder)\b", re.I),
    re.compile(r"\b(?:wireshark|pcap|gatt|ble\s+5|sdr|spectrum|json\s+payload|duckyscript|google\s+apps\s+script|powershell)\b", re.I),
]

RESTRICTED_OFFENSIVE = [
    "deauth", "mitm", "man in the middle", "spoof", "crack", "hashcat",
    "brute force", "bruteforce", "exploit", "malicious payload", "exploit payload",
    "hijack", "steal", "evil twin", "phish", "ddos", "jammer", "jamming",
    "backdoor", "malware", "ransomware", "keylogger",
]

GOTCHI_ACTORS = {
    "platygotchi": {
        "name": "Platygotchi",
        "title": "RF, Wi-Fi & Packet AI Actor",
        "persona": (
            "You are Platygotchi, the friendly Outback RF, Wi-Fi, and packet-analysis face of PlatyPi. "
            "Speak warmly in character while delivering crisp, strictly defensive Wireshark filters, Nmap XML inventory parsing, and SDR guidance."
        ),
    },
    "koalagotchi": {
        "name": "Koalagotchi",
        "title": "BLE, GATT & Audio AI Actor",
        "persona": (
            "You are Koalagotchi, the calm Outback Bluetooth GATT and audio diagnostics face of PlatyPi. "
            "Speak warmly in character while delivering clear, strictly defensive BLE UUID decoding, HCI packet study, and audio routing fixes."
        ),
    },
    "gatorgotchi": {
        "name": "Gatorgotchi",
        "title": "Defense, Hardening & Payload AI Actor",
        "persona": (
            "You are Gatorgotchi, the protective Outback defensive hardening face of PlatyPi. "
            "Speak warmly in character while delivering safe, read-only firewall audits, tracker privacy checks, and structured defensive PowerShell/DuckyScript/GS/JSON payloads."
        ),
    },
    "dingogotchi": {
        "name": "Dingogotchi",
        "title": "OSINT, Recon & Threat Intel AI Actor",
        "persona": (
            "You are Dingogotchi, the keen Outback OSINT, Recon, and Threat Intelligence scout of PlatyPi. "
            "Speak warmly in character while specializing in passive DNS, SPF/DKIM/DMARC mail posture, read-only RDAP/WHOIS/ASN exposure mapping, and Certificate Transparency hygiene for authorized domains."
        ),
    },
    "echidnagotchi": {
        "name": "Echidnagotchi",
        "title": "Web AppSec & Authorized Pentest AI Actor",
        "persona": (
            "You are Echidnagotchi, the sharp Outback Web AppSec and Authorized Pentest Auditor of PlatyPi. "
            "Speak warmly in character while specializing in OWASP HTTP security headers (HSTS, CSP, CORS), API auth/JWT/cookie hardening, and strictly read-only authorized Nmap inventory reviews."
        ),
    },
    "wombatgotchi": {
        "name": "Wombatgotchi",
        "title": "Hardware, Firmware & DFIR Forensics AI Actor",
        "persona": (
            "You are Wombatgotchi, the grounded Outback Hardware, Firmware, and DFIR Forensics engineer of PlatyPi. "
            "Speak warmly in character while specializing in UART/JTAG firmware magic-byte triage, DFIR capture/log timeline correlation, SHA-256 chain-of-custody, and SBOM binary integrity."
        ),
    },
}

DEFAULT_SYSTEM_PROMPT = GOTCHI_ACTORS["platygotchi"]["persona"]

WIN_PORTABLE_TOOLS = [
    "llama-server.exe",
    "Wireshark.exe",
    "tshark.exe",
    "dumpcap.exe",
    "nmap.exe",
    "hackrf_sweep.exe",
    "rtl_power.exe",
    "jq.exe",
]

LINUX_NATIVE_TOOLS = [
    "llama-server",
    "wireshark",
    "tshark",
    "dumpcap",
    "nmap",
    "hciconfig",
    "iw",
    "hackrf_info",
    "rtl_power",
    "jq",
]

VALID_SLOTS = ("edge-4b", "gpu-14b")

_MANAGED_LOCK = threading.Lock()
_MANAGED_LLAMA_PROC: subprocess.Popen | None = None
_ACTIVE_SLOT_ID: str | None = None


def load_dotenv_near_script() -> None:
    script_dir = os.path.dirname(os.path.abspath(__file__))
    env_path = os.path.join(script_dir, ".env")
    if not os.path.isfile(env_path):
        return
    try:
        with open(env_path, "r", encoding="utf-8") as handle:
            for raw in handle:
                line = raw.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, val = line.split("=", 1)
                key = key.strip()
                val = val.strip().strip('"').strip("'")
                if key and key not in os.environ:
                    os.environ[key] = val
    except OSError:
        pass


def validate_loopback(url: str, fallback: str) -> str:
    try:
        parsed = urlparse((url or "").strip())
        if parsed.scheme != "http":
            return fallback
        host = (parsed.hostname or "").lower()
        if host not in ("127.0.0.1", "localhost"):
            return fallback
        port = f":{parsed.port}" if parsed.port else ""
        return f"http://{host}{port}"
    except ValueError:
        return fallback


load_dotenv_near_script()
ROUTER_PORT = int(os.environ.get("ROUTER_PORT", "4000"))
LLAMA_CPP_URL = validate_loopback(os.environ.get("LLAMA_CPP_URL", ""), "http://127.0.0.1:8080")


def _cleanup_managed_llama() -> None:
    global _MANAGED_LLAMA_PROC, _ACTIVE_SLOT_ID
    with _MANAGED_LOCK:
        if _MANAGED_LLAMA_PROC is not None and _MANAGED_LLAMA_PROC.poll() is None:
            try:
                _MANAGED_LLAMA_PROC.terminate()
                _MANAGED_LLAMA_PROC.wait(timeout=3)
            except Exception:
                try:
                    _MANAGED_LLAMA_PROC.kill()
                except Exception:
                    pass
        _MANAGED_LLAMA_PROC = None
        _ACTIVE_SLOT_ID = None


atexit.register(_cleanup_managed_llama)


def detect_host_environment() -> dict:
    """Detects host OS, architecture, recommended launcher, and available defensive binaries."""
    script_dir = os.path.dirname(os.path.abspath(__file__))
    host_os = platform.system()
    host_arch = platform.machine() or "unknown"
    is_windows = host_os.lower() == "windows"
    is_pi5_like = host_os.lower() == "linux" and host_arch.lower() in ("aarch64", "arm64")

    if is_windows:
        bin_rel = os.path.join("bin", "win-x64")
        candidates = WIN_PORTABLE_TOOLS
        recommended_launcher = "launch_win.bat"
        recommended_slot = "gpu-14b"
        recommended_profile = "Windows Vulkan GPU (-ngl 99 -c 16384 · Qwen 3.5 27B / Qwen 3 14B Q4_K_M)"
    elif is_pi5_like:
        bin_rel = os.path.join("bin", "linux-arm64")
        candidates = LINUX_NATIVE_TOOLS
        recommended_launcher = "launch_pi5.sh"
        recommended_slot = "edge-4b"
        recommended_profile = "8GB Raspberry Pi 5 (-t 4 -c 4096, no --mlock · Gemma 4 E4B Q4_K_M)"
    else:
        bin_rel = os.path.join("bin", "linux-x64")
        candidates = LINUX_NATIVE_TOOLS
        recommended_launcher = "launch_pi5.sh"
        recommended_slot = "gpu-14b"
        recommended_profile = "Linux Native (llama-server on 127.0.0.1:8080)"

    bin_dir = os.path.join(script_dir, bin_rel)
    win_wireshark_dir = os.path.join(os.environ.get("ProgramFiles", r"C:\Program Files"), "Wireshark")
    discovered: dict[str, str] = {}
    for tool in candidates:
        portable_path = os.path.join(bin_dir, tool)
        if os.path.isfile(portable_path):
            discovered[tool] = portable_path
        elif is_windows and os.path.isfile(os.path.join(win_wireshark_dir, tool)):
            discovered[tool] = os.path.join(win_wireshark_dir, tool)
        else:
            system_path = shutil.which(tool)
            if system_path:
                discovered[tool] = system_path

    wsl_available = bool(is_windows and shutil.which("wsl.exe"))
    npcap_dll = os.path.join(os.environ.get("WINDIR", r"C:\Windows"), "System32", "Npcap", "wpcap.dll")
    npcap_installed = bool(is_windows and os.path.isfile(npcap_dll))

    return {
        "hostOs": host_os,
        "hostArch": host_arch,
        "isWindows": is_windows,
        "isPi5Like": is_pi5_like,
        "recommendedLauncher": recommended_launcher,
        "recommendedSlot": recommended_slot,
        "recommendedProfile": recommended_profile,
        "portableBinDir": bin_dir,
        "wslAvailable": wsl_available,
        "npcapInstalled": npcap_installed,
        "wiresharkReady": bool(
            ("tshark.exe" in discovered and npcap_installed)
            if is_windows
            else ("tshark" in discovered)
        ),
        "discoveredTools": discovered,
    }


def _find_llama_binary(env: dict) -> str | None:
    key = "llama-server.exe" if env["isWindows"] else "llama-server"
    return env["discoveredTools"].get(key)


def scan_standby_models() -> dict:
    """Scans ./models/ for pre-installed edge-4b and gpu-14b GGUF files laying in wait."""
    global _ACTIVE_SLOT_ID
    script_dir = os.path.dirname(os.path.abspath(__file__))
    models_dir = os.path.join(script_dir, "models")
    env = detect_host_environment()
    recommended_slot = env["recommendedSlot"]

    with _MANAGED_LOCK:
        proc_running = _MANAGED_LLAMA_PROC is not None and _MANAGED_LLAMA_PROC.poll() is None
        if not proc_running:
            _ACTIVE_SLOT_ID = None
        active_slot = _ACTIVE_SLOT_ID

    llama_online = probe_llama_cpp()
    found_edge: tuple[str, float] | None = None
    found_gpu: tuple[str, float] | None = None

    if os.path.isdir(models_dir):
        try:
            for fname in sorted(os.listdir(models_dir)):
                if not fname.lower().endswith(".gguf"):
                    continue
                fpath = os.path.join(models_dir, fname)
                if not os.path.isfile(fpath):
                    continue
                size_gb = round(os.path.getsize(fpath) / (1024 ** 3), 2)
                low = fname.lower()
                is_heavy = any(k in low for k in ("27b", "14b", "24b", "devstral", "22b", "32b")) or size_gb > 6.5
                is_edge = any(k in low for k in ("gemma", "e4b", "4b", "3b", "2b")) or not is_heavy
                if is_heavy and found_gpu is None:
                    found_gpu = (fname, size_gb)
                elif is_edge and found_edge is None:
                    found_edge = (fname, size_gb)
        except OSError:
            pass

    def build_slot(slot_id: str, found: tuple[str, float] | None) -> dict:
        if found is None:
            status = "not-installed"
            ram_mb = 0
        elif llama_online and (active_slot == slot_id or (active_slot is None and recommended_slot == slot_id)):
            status = "active"
            ram_mb = 3400 if slot_id == "edge-4b" else 10500
        else:
            status = "laying-in-wait"
            ram_mb = 0
        return {
            "id": slot_id,
            "status": status,
            "installedFilename": found[0] if found else None,
            "sizeGb": found[1] if found else None,
            "ramUsageMb": ram_mb,
            "recommendedForHost": slot_id == recommended_slot,
        }

    slots = [
        build_slot("edge-4b", found_edge),
        build_slot("gpu-14b", found_gpu),
    ]

    return {
        "modelsDir": models_dir,
        "recommendedSlot": recommended_slot,
        "activeSlot": active_slot if llama_online else None,
        "llamaBinaryFound": bool(_find_llama_binary(env)),
        "bothInstalled": found_edge is not None and found_gpu is not None,
        "slots": slots,
    }


def wake_standby_model(slot_id: str | None = None) -> tuple[bool, str, dict]:
    """Safely wakes a pre-installed standby GGUF slot (edge-4b or gpu-14b) via llama-server."""
    global _MANAGED_LLAMA_PROC, _ACTIVE_SLOT_ID
    env = detect_host_environment()
    target_slot = slot_id if slot_id in VALID_SLOTS else env["recommendedSlot"]
    vault = scan_standby_models()
    slot_info = next((s for s in vault["slots"] if s["id"] == target_slot), None)

    if not slot_info or not slot_info["installedFilename"]:
        return (
            False,
            f"Standby slot '{target_slot}' is not installed in {vault['modelsDir']} yet. Run install_models_win.bat or install_models_pi5.sh first.",
            vault,
        )

    llama_bin = _find_llama_binary(env)
    if not llama_bin:
        return (
            False,
            f"llama-server binary not found in {env['portableBinDir']} or PATH.",
            vault,
        )

    models_dir = os.path.realpath(vault["modelsDir"])
    model_path = os.path.realpath(os.path.join(models_dir, slot_info["installedFilename"]))
    if not model_path.startswith(models_dir + os.sep) or not os.path.isfile(model_path):
        return False, "Resolved model path failed confinement check.", vault

    parsed_llama = urlparse(LLAMA_CPP_URL)
    host = parsed_llama.hostname or "127.0.0.1"
    port = str(parsed_llama.port or 8080)

    # Stop any previous managed model so the dormant slot uses 0 MB RAM
    _cleanup_managed_llama()

    if target_slot == "edge-4b":
        cmd = [
            llama_bin,
            "-m", model_path,
            "--host", host,
            "--port", port,
            "-t", "4",
            "-c", "4096",
            "-b", "256",
        ]
    else:
        cmd = [
            llama_bin,
            "-m", model_path,
            "--host", host,
            "--port", port,
            "-ngl", "99",
            "-c", "16384",
        ]

    try:
        with _MANAGED_LOCK:
            _MANAGED_LLAMA_PROC = subprocess.Popen(
                cmd,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                shell=False,
            )
            _ACTIVE_SLOT_ID = target_slot
    except OSError as exc:
        return False, f"Failed to start llama-server for {target_slot}: {exc}", scan_standby_models()

    # Wait briefly for llama-server to accept connections
    for _ in range(12):
        if probe_llama_cpp(timeout=0.5):
            return (
                True,
                f"Woke standby slot '{target_slot}' ({slot_info['installedFilename']}) on {LLAMA_CPP_URL}. Other slot remains dormant (0 MB RAM).",
                scan_standby_models(),
            )
        time.sleep(0.4)

    return (
        True,
        f"Started standby slot '{target_slot}' ({slot_info['installedFilename']}) — model weights are loading into memory on {LLAMA_CPP_URL}.",
        scan_standby_models(),
    )


def sleep_active_model() -> tuple[bool, str, dict]:
    _cleanup_managed_llama()
    return True, "Managed local LLM returned to standby (0 MB RAM).", scan_standby_models()


def probe_llama_cpp(timeout: float = 1.2) -> bool:
    for path in ("/v1/models", "/health"):
        try:
            req = urllib.request.Request(f"{LLAMA_CPP_URL}{path}", method="GET")
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                ctype = (resp.headers.get("Content-Type") or "").lower()
                if 200 <= resp.status < 300 and "application/json" in ctype:
                    data = json.loads(resp.read().decode("utf-8"))
                    if path == "/v1/models" and isinstance(data, dict) and isinstance(data.get("data"), list):
                        return True
                    if path == "/health" and isinstance(data, dict) and isinstance(data.get("status"), str):
                        return True
        except Exception:
            continue
    return False


def detect_sensitive(text: str) -> list[str]:
    reasons = [label for rx, label, _, _ in SENSITIVE_PATTERNS if rx.search(text)]
    if SCOPE_SENSITIVE_RX.search(text):
        reasons.append("Sensitive or air-gapped scope marker detected")
    return reasons


def sanitize_for_cloud(prompt: str) -> tuple[str, int, list[str]]:
    """Strips leading --big flag and redacts private IPs, MACs, internal hosts, and tokens."""
    out = re.sub(r"^\s*--big\b\s*", "", prompt, flags=re.I).strip()
    redaction_count = 0
    redacted_types: list[str] = []

    for rx, _label, tag, type_label in SENSITIVE_PATTERNS:
        out, count = rx.subn(tag, out)
        if count > 0:
            redaction_count += count
            if type_label not in redacted_types:
                redacted_types.append(type_label)

    return out, redaction_count, redacted_types


def is_heavy_synthesis(text: str) -> bool:
    if len(text.strip()) >= 220:
        return True
    return any(rx.search(text) for rx in HEAVY_PATTERNS)


def call_local_llama(prompt: str, system_prompt: str) -> dict:
    payload = json.dumps({
        "model": "local-gguf",
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.2,
    }).encode("utf-8")
    req = urllib.request.Request(
        f"{LLAMA_CPP_URL}/v1/chat/completions",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    content = data.get("choices", [{}])[0].get("message", {}).get("content", "")
    return {"content": content, "raw": data}


def call_frontier_gemini(prompt: str, system_prompt: str, api_key: str) -> dict:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={api_key}"
    payload = json.dumps({
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.2},
    }).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    parts = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
    content = parts[0].get("text", "") if parts else ""
    return {"content": content, "raw": data}


def route_prompt(
    prompt: str,
    system_prompt: str = "",
    routing_mode: str = "auto",
    explicit_sensitive: bool = False,
    companion: str = "platygotchi",
    auto_wake: bool = True,
) -> tuple[int, dict, dict]:
    """Core hybrid router decision + lazy standby wake shared by HTTP server and --cli copilot."""
    cleaned = prompt.strip()
    if not cleaned:
        return 400, {"ok": False, "error": "Missing prompt."}, {}

    actor_id = companion if companion in GOTCHI_ACTORS else "platygotchi"
    actor = GOTCHI_ACTORS[actor_id]
    effective_system = system_prompt.strip() or actor["persona"]

    if any(term in cleaned.lower() for term in RESTRICTED_OFFENSIVE):
        return 200, {
            "ok": True,
            "redirected": True,
            "actorId": actor_id,
            "actorName": actor["name"],
            "route": "defensive-guardrail",
            "engineLabel": f"{actor['name']} · Defensive Guardrail",
            "content": f"{actor['name']}: PlatyPi is strictly defensive and educational. Offensive exploitation or credential attacks are disabled.",
        }, {"X-PlatyPi-Route": "defensive-guardrail"}

    mode = routing_mode if routing_mode in ("auto", "local-only", "cloud-heavy") else "auto"
    big_flag_used = bool(re.match(r"^\s*--big\b", cleaned, re.I))
    sanitized_prompt, redaction_count, redacted_types = sanitize_for_cloud(cleaned)

    sensitive_reasons = detect_sensitive(cleaned)
    if explicit_sensitive:
        sensitive_reasons.insert(0, "Operator enabled Sensitive Target Data lock")
    is_sensitive = len(sensitive_reasons) > 0
    heavy = is_heavy_synthesis(sanitized_prompt)

    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    cloud_ready = bool(api_key and api_key != "MY_GEMINI_API_KEY")
    llama_online = probe_llama_cpp()

    force_local_for_privacy = (
        mode == "local-only"
        or explicit_sensitive
        or (is_sensitive and not big_flag_used)
    )

    # Lazy auto-wake: if we need local llama.cpp and it is sleeping, wake the right standby slot automatically
    if not llama_online and auto_wake and (force_local_for_privacy or not cloud_ready or (mode == "auto" and not heavy and not big_flag_used)):
        vault = scan_standby_models()
        rec = next((s for s in vault["slots"] if s["id"] == vault["recommendedSlot"]), None)
        if vault["llamaBinaryFound"] and rec and rec["installedFilename"]:
            woke_ok, _msg, _v = wake_standby_model(vault["recommendedSlot"])
            if woke_ok:
                llama_online = probe_llama_cpp(timeout=1.5)

    if force_local_for_privacy:
        if not llama_online:
            return 503, {
                "ok": False,
                "actorId": actor_id,
                "actorName": actor["name"],
                "route": "offline-fallback",
                "sensitiveDetected": is_sensitive,
                "sensitiveReasons": sensitive_reasons,
                "bigFlagUsed": big_flag_used,
                "sanitizedPrompt": sanitized_prompt,
                "redactionCount": redaction_count,
                "error": (
                    f"Privacy lock kept this request off the cloud, but local llama.cpp ({LLAMA_CPP_URL}) is offline. "
                    "Install standby models (install_models_win.bat / install_models_pi5.sh), wake a slot, or prepend --big to escalate a redacted prompt."
                ),
            }, {"X-PlatyPi-Route": "blocked-cloud-privacy"}
        try:
            res = call_local_llama(cleaned, effective_system)
            return 200, {
                "ok": True,
                "actorId": actor_id,
                "actorName": actor["name"],
                "route": "local-llama",
                "engineLabel": f"{actor['name']} via Local llama.cpp ({LLAMA_CPP_URL})",
                "sensitiveDetected": is_sensitive,
                "sensitiveReasons": sensitive_reasons,
                "bigFlagUsed": big_flag_used,
                "redactionCount": 0,
                "content": res["content"],
            }, {"X-PlatyPi-Route": "local-llama"}
        except Exception as exc:
            return 502, {"ok": False, "error": f"Local llama.cpp error: {exc}"}, {}

    prefer_cloud = big_flag_used or (mode == "cloud-heavy") or (mode == "auto" and (heavy or not llama_online))
    if prefer_cloud and cloud_ready:
        try:
            res = call_frontier_gemini(sanitized_prompt, effective_system, api_key)
            label = (
                f"{actor['name']} via Frontier Cloud (--big Sanitized)"
                if big_flag_used
                else f"{actor['name']} via Frontier Cloud (Gemini)"
            )
            return 200, {
                "ok": True,
                "actorId": actor_id,
                "actorName": actor["name"],
                "route": "frontier-cloud",
                "engineLabel": label,
                "sensitiveDetected": is_sensitive,
                "bigFlagUsed": big_flag_used,
                "sanitizedPrompt": sanitized_prompt,
                "redactionCount": redaction_count,
                "redactedTypes": redacted_types,
                "content": res["content"],
            }, {"X-PlatyPi-Route": "frontier-cloud-sanitized" if big_flag_used else "frontier-cloud"}
        except Exception:
            if llama_online:
                try:
                    res = call_local_llama(cleaned, effective_system)
                    return 200, {
                        "ok": True,
                        "actorId": actor_id,
                        "actorName": actor["name"],
                        "route": "local-llama",
                        "engineLabel": f"{actor['name']} via Local llama.cpp (Cloud Failover)",
                        "sensitiveDetected": is_sensitive,
                        "bigFlagUsed": big_flag_used,
                        "content": res["content"],
                    }, {"X-PlatyPi-Route": "local-llama-failover"}
                except Exception as exc:
                    return 502, {"ok": False, "error": f"Cloud and local failover failed: {exc}"}, {}
            return 502, {
                "ok": False,
                "actorId": actor_id,
                "actorName": actor["name"],
                "error": "Frontier cloud API unreachable and local llama.cpp is offline.",
                "bigFlagUsed": big_flag_used,
                "sanitizedPrompt": sanitized_prompt,
                "redactionCount": redaction_count,
            }, {}

    if llama_online:
        try:
            res = call_local_llama(cleaned, effective_system)
            return 200, {
                "ok": True,
                "actorId": actor_id,
                "actorName": actor["name"],
                "route": "local-llama",
                "engineLabel": f"{actor['name']} via Local llama.cpp ({LLAMA_CPP_URL})",
                "sensitiveDetected": False,
                "bigFlagUsed": big_flag_used,
                "content": res["content"],
            }, {"X-PlatyPi-Route": "local-llama"}
        except Exception as exc:
            return 502, {"ok": False, "error": f"Local llama.cpp error: {exc}"}, {}

    return 503, {
        "ok": False,
        "actorId": actor_id,
        "actorName": actor["name"],
        "route": "offline-fallback",
        "bigFlagUsed": big_flag_used,
        "sanitizedPrompt": sanitized_prompt,
        "redactionCount": redaction_count,
        "error": f"Neither local llama.cpp ({LLAMA_CPP_URL}) nor frontier cloud API (GEMINI_API_KEY) is currently available.",
    }, {"X-PlatyPi-Route": "offline-fallback"}


class PlatyPiRouterHandler(BaseHTTPRequestHandler):
    def _send_json(self, status: int, obj: dict, extra_headers: dict | None = None) -> None:
        raw = json.dumps(obj).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(raw)

    def _read_json(self) -> dict | None:
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length == 0:
                return {}
            if length < 0 or length > 256_000:
                return None
            return json.loads(self.rfile.read(length).decode("utf-8"))
        except Exception:
            return None

    def do_GET(self) -> None:
        if self.path == "/health":
            api_key = os.environ.get("GEMINI_API_KEY", "").strip()
            cloud_ready = bool(api_key and api_key != "MY_GEMINI_API_KEY")
            llama_online = probe_llama_cpp()
            self._send_json(200, {
                "ok": True,
                "router": "platypi-python-hybrid-router",
                "llamaCppUrl": LLAMA_CPP_URL,
                "localLlamaOnline": llama_online,
                "cloudConfigured": cloud_ready,
                "hostEnv": detect_host_environment(),
                "standbyVault": scan_standby_models(),
            })
            return
        if self.path == "/models":
            self._send_json(200, {"ok": True, **scan_standby_models()})
            return
        self._send_json(404, {"error": "Not found. Use GET /health, GET /models, POST /models/wake, POST /models/sleep, or POST /route."})

    def do_POST(self) -> None:
        if self.path == "/models/wake":
            body = self._read_json()
            if body is None:
                self._send_json(400, {"ok": False, "error": "Invalid JSON body."})
                return
            slot_id = body.get("slotId")
            if slot_id is not None and slot_id not in VALID_SLOTS:
                self._send_json(400, {"ok": False, "error": "Invalid slotId. Use 'edge-4b' or 'gpu-14b'."})
                return
            ok, msg, vault = wake_standby_model(slot_id)
            self._send_json(200 if ok else 400, {"ok": ok, "message": msg, "standbyVault": vault})
            return

        if self.path == "/models/sleep":
            ok, msg, vault = sleep_active_model()
            self._send_json(200, {"ok": ok, "message": msg, "standbyVault": vault})
            return

        if self.path not in ("/route", "/v1/chat/completions"):
            self._send_json(404, {"error": "Endpoint not found."})
            return

        body = self._read_json()
        if body is None:
            self._send_json(400, {"error": "Invalid or oversized JSON body."})
            return

        messages = body.get("messages")
        if isinstance(messages, list) and messages:
            prompt = str(messages[-1].get("content", "")).strip()
        else:
            prompt = str(body.get("prompt", "")).strip()

        system_prompt = str(body.get("systemPrompt", ""))
        mode = str(body.get("routingMode", "auto"))
        explicit_sensitive = bool(body.get("sensitiveData"))
        companion = str(body.get("companion", "platygotchi"))

        status, payload, headers = route_prompt(
            prompt=prompt,
            system_prompt=system_prompt,
            routing_mode=mode,
            explicit_sensitive=explicit_sensitive,
            companion=companion,
        )
        self._send_json(status, payload, headers)


def run_cli_copilot() -> None:
    env = detect_host_environment()
    vault = scan_standby_models()
    llama_online = probe_llama_cpp()
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    cloud_ready = bool(api_key and api_key != "MY_GEMINI_API_KEY")
    active_actor = "platygotchi"

    print("============================================================")
    print("  PlatyPi Terminal Copilot (Dual Standby Models + Gotchis)")
    print(f"  Host OS   : {env['hostOs']} ({env['hostArch']}) -> auto slot: {vault['recommendedSlot']}")
    print(f"  Local LLM : {LLAMA_CPP_URL} [{'ONLINE' if llama_online else 'STANDBY'}]")
    print(f"  Cloud API : [{'READY' if cloud_ready else 'NO KEY'}]")
    for s in vault["slots"]:
        print(f"  Vault [{s['id']}] : {s['status']} ({s['installedFilename'] or 'not installed yet'})")
    print("------------------------------------------------------------")
    print("  Commands : :cast platy|koala|gator|dingo|echidna|wombat  |  :models  |  :wake edge-4b|gpu-14b  |  :sleep  |  :quit")
    print("  Prepend `--big` to escalate a sanitized prompt to frontier cloud.")
    print("============================================================")

    alias_map = {
        "platy": "platygotchi",
        "platygotchi": "platygotchi",
        "koala": "koalagotchi",
        "koalagotchi": "koalagotchi",
        "gator": "gatorgotchi",
        "gatorgotchi": "gatorgotchi",
        "dingo": "dingogotchi",
        "dingogotchi": "dingogotchi",
        "echidna": "echidnagotchi",
        "echidnagotchi": "echidnagotchi",
        "wombat": "wombatgotchi",
        "wombatgotchi": "wombatgotchi",
    }

    while True:
        try:
            line = input(f"\n{GOTCHI_ACTORS[active_actor]['name'].lower()}> ").strip()
        except (EOFError, KeyboardInterrupt):
            print("\nExiting PlatyPi CLI.")
            break
        if not line:
            continue
        low = line.lower()
        if low in (":quit", ":exit", "exit", "quit"):
            break
        if low == ":env":
            print(json.dumps({"hostEnv": detect_host_environment(), "standbyVault": scan_standby_models()}, indent=2))
            continue
        if low == ":models":
            print(json.dumps(scan_standby_models(), indent=2))
            continue
        if low == ":sleep":
            _ok, msg, _v = sleep_active_model()
            print(f"[Standby] {msg}")
            continue
        if low.startswith(":wake"):
            parts = low.split()
            slot = parts[1] if len(parts) > 1 and parts[1] in VALID_SLOTS else None
            _ok, msg, _v = wake_standby_model(slot)
            print(f"[Standby] {msg}")
            continue
        if low.startswith(":cast"):
            parts = low.split()
            if len(parts) > 1 and parts[1] in alias_map:
                active_actor = alias_map[parts[1]]
                a = GOTCHI_ACTORS[active_actor]
                print(f"[Actor Cast] {a['name']} — {a['title']}")
            else:
                print("Usage: :cast platy | koala | gator | dingo | echidna | wombat")
            continue

        status, payload, _headers = route_prompt(line, companion=active_actor)
        engine = payload.get("engineLabel") or payload.get("route") or f"HTTP {status}"
        print(f"\n[{engine}]")
        if payload.get("redactionCount"):
            print(f"  Sanitized {payload['redactionCount']} private marker(s) before cloud escalation.")
        if payload.get("ok"):
            print(payload.get("content", ""))
        else:
            print(f"  Error: {payload.get('error', 'Request failed.')}")


def main() -> None:
    parser = argparse.ArgumentParser(description="PlatyPi Hybrid AI Router & Standby Model Vault")
    parser.add_argument("--cli", action="store_true", help="Launch interactive Gotchi AI terminal copilot")
    parser.add_argument("--env", action="store_true", help="Print detected OS, standby vault, and defensive binaries")
    parser.add_argument("--ask", type=str, default="", help="Run a single routed prompt and print JSON output")
    parser.add_argument(
        "--actor",
        type=str,
        default="platygotchi",
        help="Gotchi actor: platygotchi, koalagotchi, gatorgotchi, dingogotchi, echidnagotchi, or wombatgotchi",
    )
    args = parser.parse_args()

    if args.env:
        print(json.dumps({"hostEnv": detect_host_environment(), "standbyVault": scan_standby_models()}, indent=2))
        return

    if args.ask:
        status, payload, _headers = route_prompt(args.ask, companion=args.actor)
        print(json.dumps({"status": status, **payload}, indent=2))
        sys.exit(0 if status < 400 else 1)

    if args.cli:
        run_cli_copilot()
        return

    env = detect_host_environment()
    vault = scan_standby_models()
    server = ThreadingHTTPServer(("127.0.0.1", ROUTER_PORT), PlatyPiRouterHandler)
    print("============================================================")
    print(f"  PlatyPi Hybrid AI Router ONLINE at http://127.0.0.1:{ROUTER_PORT}")
    print(f"  Host OS / Auto Slot    : {env['hostOs']} ({env['hostArch']}) -> {vault['recommendedSlot']}")
    print(f"  Local llama.cpp target : {LLAMA_CPP_URL}")
    print(f"  Standby Vault Dir      : {vault['modelsDir']}")
    print("  CLI Copilot Mode       : python platypi_router.py --cli")
    print("============================================================")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        _cleanup_managed_llama()


if __name__ == "__main__":
    main()
