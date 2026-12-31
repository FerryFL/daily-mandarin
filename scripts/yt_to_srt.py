#!/usr/bin/env python3
"""
Local YouTube-to-Mandarin-SRT generator using yt-dlp + faster-whisper (100% free & offline).

Usage (CLI):
  .venv-whisper/Scripts/python.exe scripts/yt_to_srt.py --url "https://www.youtube.com/watch?v=VIDEO_ID" --model small --output-srt out.srt

Usage (Streaming NDJSON API mode for Next.js):
  .venv-whisper/Scripts/python.exe scripts/yt_to_srt.py --url "VIDEO_ID" --model small --clip-start 0 --clip-end 180 --stream
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path
from typing import Any

# Ensure UTF-8 stdout/stderr on Windows
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

STREAM_MODE = False

EXPECTED_MODEL_BYTES: dict[str, int] = {
    "tiny": 75 * 1024 * 1024,
    "base": 145 * 1024 * 1024,
    "small": 485 * 1024 * 1024,
    "medium": 1530 * 1024 * 1024,
    "large-v3-turbo": 1620 * 1024 * 1024,
}


def emit_event(payload: dict[str, Any]) -> None:
    if STREAM_MODE:
        print(json.dumps(payload, ensure_ascii=False), flush=True)


def log(msg: str) -> None:
    print(f"[yt_to_srt] {msg}", file=sys.stderr, flush=True)


def emit_progress(stage: str, percent: float | None, message: str) -> None:
    pct = None if percent is None else max(0, min(100, round(percent, 1)))
    log(f"[{stage}] {message}" + (f" ({pct}%)" if pct is not None else ""))
    emit_event(
        {
            "type": "progress",
            "stage": stage,
            "percent": pct,
            "message": message,
        }
    )


def format_mmss(seconds: float) -> str:
    total = max(0, int(seconds))
    mins = total // 60
    secs = total % 60
    return f"{mins:02d}:{secs:02d}"


def normalize_youtube_url(url_or_id: str) -> str:
    raw = url_or_id.strip()
    if re.fullmatch(r"[a-zA-Z0-9_-]{11}", raw):
        return f"https://www.youtube.com/watch?v={raw}"
    return raw


def format_srt_timestamp(seconds: float) -> str:
    total_ms = max(0, int(round(seconds * 1000)))
    hours = total_ms // 3_600_000
    minutes = (total_ms % 3_600_000) // 60_000
    secs = (total_ms % 60_000) // 1000
    ms = total_ms % 1000
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{ms:03d}"


def build_srt(segments: list[dict[str, Any]], text_key: str = "text") -> str:
    blocks: list[str] = []
    idx = 0
    for seg in segments:
        start_ts = format_srt_timestamp(seg["start"])
        end_ts = format_srt_timestamp(seg["end"])
        text = str(seg.get(text_key) or "").strip()
        if not text:
            continue
        idx += 1
        blocks.append(f"{idx}\n{start_ts} --> {end_ts}\n{text}")
    return "\n\n".join(blocks) + ("\n" if blocks else "")


def _gtx_translate(text: str, session: Any) -> str:
    resp = session.post(
        "https://translate.googleapis.com/translate_a/single",
        params={"client": "gtx", "sl": "zh-CN", "tl": "id", "dt": "t"},
        data={"q": text},
        headers={"User-Agent": "Mozilla/5.0"},
        timeout=15,
    )
    resp.raise_for_status()
    data = resp.json()
    parts = data[0] if isinstance(data, list) and data else []
    return "".join(str(p[0]) for p in parts if isinstance(p, list) and p and p[0]).strip()


def translate_segments_to_id(segments: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """
    Translates Mandarin segments to Indonesian using Google Translate GTX endpoint (free, reliable).
    Uses chunked newline batches for speed with safe per-line fallback.
    """
    if not segments:
        return segments

    try:
        import requests
    except Exception as exc:
        log(f"requests tidak tersedia ({exc}), melewati terjemahan Indonesia.")
        return segments

    session = requests.Session()
    total = len(segments)
    batch_size = 15
    translated_ok = 0

    emit_progress(
        "translate_id",
        0,
        f"Menerjemahkan {total} kalimat Mandarin ke Bahasa Indonesia...",
    )

    for start_idx in range(0, total, batch_size):
        chunk = segments[start_idx : start_idx + batch_size]
        texts = [str(s.get("text") or "").replace("\n", " ").strip() for s in chunk]

        translated_lines: list[str] | None = None
        try:
            joined = "\n".join(texts)
            if len(joined) <= 4200:
                res = _gtx_translate(joined, session)
                split_lines = [line.strip() for line in res.splitlines()]
                if len(split_lines) == len(chunk):
                    translated_lines = split_lines
        except Exception as exc:
            log(f"Batch translate fallback ({exc})")

        if translated_lines is None:
            translated_lines = []
            for t in texts:
                if not t:
                    translated_lines.append("")
                    continue
                try:
                    out = _gtx_translate(t, session)
                    translated_lines.append(out)
                except Exception as exc:
                    log(f"Single-line translate error: {exc}")
                    translated_lines.append("")
                time.sleep(0.1)

        for seg, id_text in zip(chunk, translated_lines):
            seg["meaning_id"] = id_text
            if id_text:
                translated_ok += 1

        done_count = min(total, start_idx + len(chunk))
        pct = (done_count / total) * 100.0
        emit_progress(
            "translate_id",
            pct,
            f"Menerjemahkan ke Bahasa Indonesia: {done_count} / {total} kalimat",
        )
        if done_count < total:
            time.sleep(0.2)

    emit_progress(
        "translate_id",
        100,
        f"Terjemahan Bahasa Indonesia selesai ({translated_ok}/{total} kalimat)!",
    )
    return segments


def get_ffmpeg_path() -> str:
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return "ffmpeg"


ZH_LANG_PRIORITY = [
    "zh-hans",
    "zh-cn",
    "zh-sg",
    "zh",
    "zh-hant",
    "zh-tw",
    "zh-hk",
]

ID_LANG_PRIORITY = [
    "id",
    "id-id",
    "in",
    "in-id",
]


def _pick_chinese_sub_lang(tracks: dict[str, Any]) -> str | None:
    if not isinstance(tracks, dict) or not tracks:
        return None
    lower_map = {k.lower(): k for k in tracks.keys()}
    for pref in ZH_LANG_PRIORITY:
        if pref in lower_map:
            return lower_map[pref]
    # Fallback: any track starting with "zh"
    for k_low, orig in lower_map.items():
        if k_low.startswith("zh"):
            return orig
    return None


def _pick_indonesian_sub_lang(tracks: dict[str, Any]) -> str | None:
    if not isinstance(tracks, dict) or not tracks:
        return None
    lower_map = {k.lower(): k for k in tracks.keys()}
    for pref in ID_LANG_PRIORITY:
        if pref in lower_map:
            return lower_map[pref]
    for k_low, orig in lower_map.items():
        if (
            k_low == "ind"
            or k_low.startswith("id-")
            or k_low.startswith("id_")
            or k_low.startswith("id.")
            or k_low.startswith("in-")
            or k_low == "indonesian"
        ):
            return orig
    # Fallback: inspect format display names (e.g. "Indonesian")
    for orig, fmts in tracks.items():
        if isinstance(fmts, list):
            for fmt in fmts:
                if isinstance(fmt, dict):
                    name = str(fmt.get("name") or "").lower()
                    if "indonesian" in name or "bahasa indonesia" in name:
                        return orig
    return None


def _clean_caption_text(raw: str) -> str:
    text = re.sub(r"<[^>]+>", "", raw)
    text = text.replace("\u200b", "").replace("\ufeff", "")
    text = re.sub(r"\s+", " ", text).strip()
    return text


def _parse_timestamp_to_seconds(ts: str) -> float:
    ts = ts.strip().replace(",", ".")
    parts = ts.split(":")
    if len(parts) == 3:
        h, m, s = parts
        return int(h) * 3600 + int(m) * 60 + float(s)
    if len(parts) == 2:
        m, s = parts
        return int(m) * 60 + float(s)
    return float(ts)


def _parse_json3_subtitles(path: Path) -> list[dict[str, Any]]:
    data = json.loads(path.read_text(encoding="utf-8", errors="replace"))
    events = data.get("events") or []
    segments: list[dict[str, Any]] = []
    for ev in events:
        if not isinstance(ev, dict):
            continue
        segs = ev.get("segs")
        if not segs or not isinstance(segs, list):
            continue
        start_ms = ev.get("tStartMs")
        if start_ms is None:
            continue
        dur_ms = ev.get("dDurationMs") or 0
        raw_text = "".join(str(s.get("utf8") or "") for s in segs if isinstance(s, dict))
        text = _clean_caption_text(raw_text)
        if not text:
            continue
        start_s = round(float(start_ms) / 1000.0, 2)
        end_s = round((float(start_ms) + float(dur_ms)) / 1000.0, 2) if dur_ms > 0 else round(start_s + 2.0, 2)
        if end_s <= start_s:
            end_s = round(start_s + 0.4, 2)
        segments.append({"start": start_s, "end": end_s, "text": text})
    return segments


def _parse_vtt_or_srt(path: Path) -> list[dict[str, Any]]:
    raw = path.read_text(encoding="utf-8", errors="replace")
    raw = raw.replace("\r\n", "\n").replace("\r", "\n")
    blocks = re.split(r"\n{2,}", raw)
    segments: list[dict[str, Any]] = []
    time_re = re.compile(
        r"(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{3})\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{3})"
    )
    for block in blocks:
        lines = [l.strip() for l in block.split("\n") if l.strip()]
        if not lines:
            continue
        ts_idx = -1
        m = None
        for i, line in enumerate(lines):
            m = time_re.search(line)
            if m:
                ts_idx = i
                break
        if ts_idx == -1 or m is None:
            continue
        start_s = round(_parse_timestamp_to_seconds(m.group(1)), 2)
        end_s = round(_parse_timestamp_to_seconds(m.group(2)), 2)
        if end_s <= start_s:
            end_s = round(start_s + 0.4, 2)
        text = _clean_caption_text(" ".join(lines[ts_idx + 1 :]))
        if not text:
            continue
        segments.append({"start": start_s, "end": end_s, "text": text})
    return segments


def _download_subtitle_from_formats(
    ydl: Any,
    formats: list[dict[str, Any]],
    work_dir: Path,
    prefix: str,
) -> Path | None:
    """
    Download subtitle directly from yt-dlp's already-extracted format URLs
    without triggering a redundant second extract_info/download call.
    """
    if not isinstance(formats, list) or not formats:
        return None

    ext_rank = {"json3": 0, "vtt": 1, "srt": 2}
    candidates = [
        f
        for f in formats
        if isinstance(f, dict)
        and f.get("url")
        and str(f.get("ext") or "").lower() in ext_rank
    ]
    candidates.sort(key=lambda f: ext_rank.get(str(f.get("ext") or "").lower(), 9))

    last_err: Exception | None = None
    for fmt in candidates:
        ext = str(fmt.get("ext") or "vtt").lower()
        sub_url = str(fmt["url"])
        for attempt in range(2):
            try:
                resp = ydl.urlopen(sub_url)
                data = resp.read()
                if data:
                    out_path = work_dir / f"{prefix}.{ext}"
                    out_path.write_bytes(data)
                    return out_path
            except Exception as exc:
                last_err = exc
                if "429" in str(exc) and attempt == 0:
                    time.sleep(1.5)
                    continue
                break

    if last_err is not None:
        raise last_err
    return None


def _extract_and_parse_track(
    ydl: Any,
    manual_subs: dict[str, Any],
    auto_subs: dict[str, Any],
    work_dir: Path,
    clip_start: float | None,
    clip_end: float | None,
    lang: str,
) -> tuple[list[dict[str, Any]], str, str]:
    is_id_mode = lang == "id"
    picker = _pick_indonesian_sub_lang if is_id_mode else _pick_chinese_sub_lang

    is_manual = True
    chosen_lang = picker(manual_subs)
    if not chosen_lang:
        is_manual = False
        chosen_lang = picker(auto_subs)

    if not chosen_lang:
        if is_id_mode:
            avail = ", ".join(sorted(list(manual_subs.keys()))[:12]) or "tidak ada"
            raise RuntimeError(
                f"CC Bahasa Indonesia tidak ditemukan di YouTube (track manual tersedia: {avail}). Silakan upload file .SRT secara manual."
            )
        raise RuntimeError(
            "Video ini tidak memiliki subtitle (CC) Mandarin di YouTube. Silakan pilih model Whisper untuk transkripsi audio."
        )

    source_kind = "manual" if is_manual else "auto"
    formats = (manual_subs if is_manual else auto_subs).get(chosen_lang) or []

    emit_progress(
        "fetch_cc",
        50,
        f"Mengunduh CC YouTube ({chosen_lang}, {source_kind})...",
    )

    sub_file = _download_subtitle_from_formats(
        ydl, formats, work_dir, f"cc_{lang}"
    )
    if not sub_file or not sub_file.is_file():
        raise RuntimeError(
            f"Subtitle CC ({chosen_lang}) terdeteksi, tetapi file gagal diunduh dari YouTube."
        )

    emit_progress("fetch_cc", 80, "Memproses & merapikan subtitle CC...")
    if sub_file.suffix.lower() == ".json3":
        raw_segments = _parse_json3_subtitles(sub_file)
    else:
        raw_segments = _parse_vtt_or_srt(sub_file)

    cc = None
    if not is_id_mode:
        try:
            from opencc import OpenCC

            cc = OpenCC("t2s")
        except Exception:
            cc = None

    segments: list[dict[str, Any]] = []
    for seg in raw_segments:
        s = float(seg["start"])
        e = float(seg["end"])
        if clip_start is not None and e <= clip_start:
            continue
        if clip_end is not None and s >= clip_end:
            continue
        if clip_start is not None and s < clip_start:
            s = round(clip_start, 2)
        if clip_end is not None and e > clip_end:
            e = round(clip_end, 2)
        if e <= s:
            continue

        text = cc.convert(seg["text"]) if cc else seg["text"]
        text = text.strip()
        if not text:
            continue

        # Deduplicate consecutive identical lines (common in rolling VTT captions)
        if segments and segments[-1]["text"] == text and abs(s - segments[-1]["end"]) < 0.6:
            segments[-1]["end"] = max(segments[-1]["end"], e)
            continue

        segments.append({"start": s, "end": e, "text": text})

    return segments, chosen_lang, source_kind


def fetch_youtube_captions(
    url: str,
    work_dir: Path,
    clip_start: float | None,
    clip_end: float | None,
    lang: str = "zh",
) -> tuple[list[dict[str, Any]], str, float | None, str]:
    """
    Fetches existing subtitles (CC) directly from YouTube via yt-dlp
    in a single extract_info call (avoids duplicate requests & 429 rate limits).
    """
    import yt_dlp

    lang_label = "Bahasa Indonesia" if lang == "id" else "Mandarin"
    emit_progress("fetch_cc", 15, f"Memeriksa daftar subtitle (CC) {lang_label} di YouTube...")

    base_opts: dict[str, Any] = {
        "skip_download": True,
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "js_runtimes": {"node": {}},
        "remote_components": ["ejs:github"],
    }

    cookies_file = os.environ.get("YT_DLP_COOKIES_FILE", "").strip().strip('"').strip("'")
    if cookies_file and Path(cookies_file).is_file():
        base_opts["cookiefile"] = cookies_file
        log("Using YT_DLP_COOKIES_FILE for YouTube CC fetch.")

    with yt_dlp.YoutubeDL(base_opts) as ydl:
        info = ydl.extract_info(url, download=False)
        title = str(info.get("title") or "youtube-video")
        duration = info.get("duration")
        manual_subs = info.get("subtitles") or {}
        auto_subs = info.get("automatic_captions") or {}

        segments, chosen_lang, source_kind = _extract_and_parse_track(
            ydl, manual_subs, auto_subs, work_dir, clip_start, clip_end, lang
        )

    emit_progress(
        "fetch_cc",
        100,
        f"CC YouTube ({chosen_lang}, {source_kind}) berhasil diambil! {len(segments)} kalimat.",
    )
    return (
        segments,
        title,
        float(duration) if duration is not None else None,
        f"youtube-cc:{chosen_lang}:{source_kind}",
    )


def fetch_youtube_captions_both(
    url: str,
    work_dir: Path,
    clip_start: float | None,
    clip_end: float | None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], str, float | None, str, str | None]:
    """
    Fetches BOTH Mandarin and Indonesian subtitles from ONE single extract_info call.
    """
    import yt_dlp

    emit_progress("fetch_cc", 15, "Memeriksa daftar CC Mandarin & Indonesia di YouTube...")

    base_opts: dict[str, Any] = {
        "skip_download": True,
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "js_runtimes": {"node": {}},
        "remote_components": ["ejs:github"],
    }

    cookies_file = os.environ.get("YT_DLP_COOKIES_FILE", "").strip().strip('"').strip("'")
    if cookies_file and Path(cookies_file).is_file():
        base_opts["cookiefile"] = cookies_file

    with yt_dlp.YoutubeDL(base_opts) as ydl:
        info = ydl.extract_info(url, download=False)
        title = str(info.get("title") or "youtube-video")
        duration = info.get("duration")
        manual_subs = info.get("subtitles") or {}
        auto_subs = info.get("automatic_captions") or {}

        zh_segments, zh_lang, zh_kind = _extract_and_parse_track(
            ydl, manual_subs, auto_subs, work_dir, clip_start, clip_end, "zh"
        )

        id_segments: list[dict[str, Any]] = []
        id_track_label: str | None = None
        try:
            time.sleep(0.4)
            id_segments, id_lang, id_kind = _extract_and_parse_track(
                ydl, manual_subs, auto_subs, work_dir, clip_start, clip_end, "id"
            )
            id_track_label = f"youtube-cc:{id_lang}:{id_kind}"
        except Exception as exc:
            log(f"Indonesian CC optional fetch note: {exc}")

    return (
        zh_segments,
        id_segments,
        title,
        float(duration) if duration is not None else None,
        f"youtube-cc:{zh_lang}:{zh_kind}",
        id_track_label,
    )


def download_audio(url: str, work_dir: Path, ffmpeg_path: str) -> tuple[Path, str, float | None]:
    import yt_dlp

    last_emit = [0.0]

    def progress_hook(d: dict[str, Any]) -> None:
        status = d.get("status")
        now = time.time()
        if status == "downloading":
            if now - last_emit[0] < 0.4:
                return
            last_emit[0] = now
            downloaded = d.get("downloaded_bytes") or 0
            total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
            if total > 0:
                pct = (downloaded / total) * 100.0
                mb_done = downloaded / (1024 * 1024)
                mb_tot = total / (1024 * 1024)
                emit_progress(
                    "download_audio",
                    pct,
                    f"Mengunduh audio YouTube... {mb_done:.1f} / {mb_tot:.1f} MB",
                )
            else:
                mb_done = downloaded / (1024 * 1024)
                emit_progress(
                    "download_audio",
                    None,
                    f"Mengunduh audio YouTube... {mb_done:.1f} MB",
                )
        elif status == "finished":
            emit_progress("download_audio", 100, "Audio YouTube selesai diunduh.")

    out_tmpl = str(work_dir / "source.%(ext)s")
    ydl_opts: dict[str, Any] = {
        "format": "bestaudio/bestaudio*/best",
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "ffmpeg_location": ffmpeg_path,
        "outtmpl": out_tmpl,
        "js_runtimes": {"node": {}},
        "remote_components": ["ejs:github"],
        "progress_hooks": [progress_hook],
    }

    cookies_file = os.environ.get("YT_DLP_COOKIES_FILE", "").strip().strip('"').strip("'")
    if cookies_file and Path(cookies_file).is_file():
        ydl_opts["cookiefile"] = cookies_file
        log("Using YT_DLP_COOKIES_FILE for YouTube authentication.")

    emit_progress("download_audio", 0, "Menghubungi YouTube & mengambil info audio...")
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=True)
            title = str(info.get("title") or "youtube-video")
            duration = info.get("duration")
    except yt_dlp.utils.DownloadError as first_err:
        if "Requested format is not available" in str(first_err):
            log("Format audio spesifik tidak tersedia, mencoba format default YouTube...")
            fallback_opts = {k: v for k, v in ydl_opts.items() if k != "format"}
            with yt_dlp.YoutubeDL(fallback_opts) as ydl:
                info = ydl.extract_info(url, download=True)
                title = str(info.get("title") or "youtube-video")
                duration = info.get("duration")
        else:
            raise

    candidates = [p for p in work_dir.glob("source.*") if p.is_file() and not p.name.endswith(".part")]
    if not candidates:
        raise RuntimeError("Gagal mendownload audio dari YouTube.")

    return candidates[0], title, float(duration) if duration is not None else None


def prepare_wav(
    input_audio: Path,
    work_dir: Path,
    ffmpeg_path: str,
    clip_start: float | None,
    clip_end: float | None,
) -> tuple[Path, float]:
    """
    Converts downloaded audio into 16kHz mono WAV (optimal for Whisper)
    and optionally trims to [clip_start, clip_end].
    Returns (wav_path, time_offset_seconds).
    """
    wav_path = work_dir / "audio_16k.wav"
    offset = max(0.0, clip_start or 0.0)

    cmd = [ffmpeg_path, "-y"]
    if offset > 0:
        cmd += ["-ss", f"{offset:.3f}"]
    cmd += ["-i", str(input_audio)]
    if clip_end is not None and clip_end > offset:
        cmd += ["-t", f"{(clip_end - offset):.3f}"]
    cmd += ["-vn", "-ac", "1", "-ar", "16000", "-acodec", "pcm_s16le", str(wav_path)]

    emit_progress("prepare_audio", 50, "Mengonversi & memotong audio (16kHz WAV)...")
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0 or not wav_path.exists():
        raise RuntimeError(f"FFmpeg gagal memproses audio: {proc.stderr[-400:]}")

    emit_progress("prepare_audio", 100, "Audio siap untuk transkripsi.")
    return wav_path, offset


def detect_device() -> tuple[str, str]:
    try:
        import ctranslate2

        if ctranslate2.get_cuda_device_count() > 0:
            return "cuda", "float16"
    except Exception:
        pass
    return "cpu", "int8"


def find_hf_model_cache_dir(model_name: str) -> Path | None:
    hub_dir = Path(os.environ.get("HF_HUB_CACHE") or (Path.home() / ".cache" / "huggingface" / "hub"))
    if not hub_dir.exists():
        return None
    target_lower = model_name.lower()
    for p in hub_dir.iterdir():
        if p.is_dir() and "whisper" in p.name.lower() and target_lower in p.name.lower():
            return p
    return None


def get_dir_size_bytes(path: Path) -> int:
    total = 0
    try:
        for root, _dirs, files in os.walk(path):
            for f in files:
                try:
                    total += (Path(root) / f).stat().st_size
                except OSError:
                    pass
    except OSError:
        pass
    return total


def monitor_model_download(model_name: str, stop_event: threading.Event) -> None:
    expected = EXPECTED_MODEL_BYTES.get(model_name, 500 * 1024 * 1024)
    expected_mb = expected / (1024 * 1024)
    start_ts = time.time()

    while not stop_event.wait(1.0):
        cache_dir = find_hf_model_cache_dir(model_name)
        if cache_dir is not None:
            blobs_dir = cache_dir / "blobs"
            size_bytes = get_dir_size_bytes(blobs_dir if blobs_dir.exists() else cache_dir)
            if size_bytes > 0:
                mb_done = size_bytes / (1024 * 1024)
                pct = min(99.0, (size_bytes / expected) * 100.0)
                emit_progress(
                    "load_model",
                    pct,
                    f"Mengunduh / memuat model Whisper '{model_name}'... {mb_done:.0f} / ~{expected_mb:.0f} MB",
                )
                continue
        elapsed = int(time.time() - start_ts)
        emit_progress(
            "load_model",
            None,
            f"Menyiapkan model Whisper '{model_name}'... ({elapsed}s)",
        )


SENTENCE_END_CHARS = ("。", "！", "？", "!", "?")


def split_segment_by_word_timestamps(
    seg: Any,
    offset: float,
    cc: Any,
) -> list[dict[str, Any]]:
    """
    Uses Whisper's word-level timestamps to snap start/end to exact speech timing
    and split multi-sentence segments at Chinese sentence boundaries (。！？).
    """
    words = getattr(seg, "words", None) or []
    if not words:
        raw_text = (seg.text or "").strip()
        if not raw_text:
            return []
        clean_text = cc.convert(raw_text) if cc else raw_text
        start_s = round(offset + float(seg.start), 2)
        end_s = round(offset + float(seg.end), 2)
        if end_s <= start_s:
            end_s = round(start_s + 0.4, 2)
        return [{"start": start_s, "end": end_s, "text": clean_text}]

    out: list[dict[str, Any]] = []
    cur_text_parts: list[str] = []
    cur_start: float | None = None
    cur_end: float | None = None

    def flush() -> None:
        nonlocal cur_text_parts, cur_start, cur_end
        joined = "".join(cur_text_parts).strip()
        if joined and cur_start is not None and cur_end is not None:
            clean_text = cc.convert(joined) if cc else joined
            s = round(offset + cur_start, 2)
            e = round(offset + cur_end, 2)
            if e <= s:
                e = round(s + 0.35, 2)
            out.append({"start": s, "end": e, "text": clean_text})
        cur_text_parts = []
        cur_start = None
        cur_end = None

    for w in words:
        w_text = str(getattr(w, "word", "") or "")
        w_start = getattr(w, "start", None)
        w_end = getattr(w, "end", None)
        if not w_text.strip():
            continue

        # Handle large gaps (>= 1.8s) between words:
        # In faster-whisper with vad_filter=True, the first 1-2 chars of a sentence
        # can occasionally snap to the previous VAD chunk before a long silence.
        # If the buffered fragment is tiny (<= 2 chars without punctuation), keep it
        # attached to the upcoming sentence and pull its start time forward!
        if (
            cur_end is not None
            and w_start is not None
            and float(w_start) - cur_end >= 1.8
            and cur_text_parts
        ):
            buffered = "".join(cur_text_parts).strip()
            if len(buffered) <= 2 and buffered[-1] not in SENTENCE_END_CHARS:
                cur_start = max(0.0, float(w_start) - 0.35)
            else:
                flush()

        if cur_start is None and w_start is not None:
            cur_start = float(w_start)
        if w_end is not None:
            cur_end = float(w_end)
        cur_text_parts.append(w_text)

        stripped = w_text.strip()
        if stripped and stripped[-1] in SENTENCE_END_CHARS:
            flush()

    flush()
    return out


def transcribe_audio(
    wav_path: Path,
    model_name: str,
    offset: float,
    language: str = "zh",
    use_vad: bool = True,
    context_hint: str | None = None,
) -> tuple[list[dict[str, Any]], str]:
    from faster_whisper import WhisperModel

    device, compute_type = detect_device()
    emit_progress(
        "load_model",
        0,
        f"Memuat model Whisper '{model_name}' ({device}/{compute_type})...",
    )

    stop_monitor = threading.Event()
    monitor_thread = threading.Thread(
        target=monitor_model_download,
        args=(model_name, stop_monitor),
        daemon=True,
    )
    monitor_thread.start()
    try:
        model = WhisperModel(model_name, device=device, compute_type=compute_type)
    finally:
        stop_monitor.set()
        monitor_thread.join(timeout=1.5)

    emit_progress("load_model", 100, f"Model Whisper '{model_name}' siap dipakai.")
    emit_progress(
        "transcribe",
        0,
        "Mulai mentranskripsi audio Mandarin"
        + (" (tanpa filter VAD — mode musik keras)..." if not use_vad else " (word-level timing)..."),
    )

    base_prompt = "以下是普通话简体中文字幕。"
    if context_hint and context_hint.strip():
        full_prompt = f"{base_prompt}相关主题与人物：{context_hint.strip()[:200]}。"
    else:
        full_prompt = base_prompt

    transcribe_kwargs: dict[str, Any] = {
        "language": language,
        "task": "transcribe",
        "vad_filter": use_vad,
        "beam_size": 5,
        "word_timestamps": True,
        "condition_on_previous_text": False,
        "repetition_penalty": 1.08,
        "no_speech_threshold": 0.65,
        "initial_prompt": full_prompt,
    }
    if use_vad:
        transcribe_kwargs["vad_parameters"] = {
            "threshold": 0.3,
            "min_speech_duration_ms": 150,
            "min_silence_duration_ms": 300,
            "speech_pad_ms": 400,
        }

    segments_iter, info = model.transcribe(str(wav_path), **transcribe_kwargs)

    total_audio_dur = float(getattr(info, "duration", 0.0) or 0.0)

    try:
        from opencc import OpenCC

        cc = OpenCC("t2s")
    except Exception:
        cc = None

    results: list[dict[str, Any]] = []
    last_emit = 0.0

    for seg in segments_iter:
        sub_segments = split_segment_by_word_timestamps(seg, offset, cc)
        if not sub_segments:
            continue
        results.extend(sub_segments)

        now = time.time()
        if now - last_emit >= 0.35:
            last_emit = now
            if total_audio_dur > 0:
                pct = min(99.0, (float(seg.end) / total_audio_dur) * 100.0)
                emit_progress(
                    "transcribe",
                    pct,
                    f"Mentranskripsi Mandarin: {format_mmss(float(seg.end))} / {format_mmss(total_audio_dur)} ({len(results)} kalimat)",
                )
            else:
                emit_progress(
                    "transcribe",
                    None,
                    f"Mentranskripsi Mandarin... ({len(results)} kalimat terdeteksi)",
                )

    emit_progress(
        "transcribe",
        100,
        f"Transkripsi selesai! {len(results)} kalimat Mandarin terdeteksi.",
    )
    return results, device


def main() -> int:
    global STREAM_MODE

    parser = argparse.ArgumentParser(description="Convert YouTube video to Mandarin SRT locally.")
    parser.add_argument("--url", required=True, help="YouTube URL or 11-char video ID")
    parser.add_argument(
        "--source",
        default="whisper",
        choices=["whisper", "youtube-cc", "youtube-cc-id", "youtube-cc-both"],
        help="Subtitle source: whisper (local STT), youtube-cc (Mandarin CC), youtube-cc-id (Indonesian CC), or youtube-cc-both (Mandarin + Indonesian CC)",
    )
    parser.add_argument(
        "--model",
        default="large-v3-turbo",
        choices=["tiny", "base", "small", "medium", "large-v3-turbo"],
        help="Whisper model size (default: large-v3-turbo)",
    )
    parser.add_argument("--clip-start", type=float, default=None, help="Clip start time in seconds")
    parser.add_argument("--clip-end", type=float, default=None, help="Clip end time in seconds")
    parser.add_argument("--output-srt", type=str, default=None, help="Optional path to save .srt file")
    parser.add_argument("--translate-id", action="store_true", help="Also translate Mandarin captions to Indonesian")
    parser.add_argument("--no-vad", action="store_true", help="Disable Silero VAD filter (better for speech over loud background music)")
    parser.add_argument("--context", type=str, default=None, help="Optional topic/character context hint for Whisper initial_prompt")
    parser.add_argument("--json", action="store_true", help="Output result as JSON on stdout")
    parser.add_argument("--stream", action="store_true", help="Stream NDJSON progress & final result on stdout")
    args = parser.parse_args()

    STREAM_MODE = bool(args.stream)

    t0 = time.time()
    url = normalize_youtube_url(args.url)

    id_segments_both: list[dict[str, Any]] | None = None
    id_device_both: str | None = None

    with tempfile.TemporaryDirectory(prefix="daily_mandarin_srt_") as tmp:
        work_dir = Path(tmp)
        if args.source == "youtube-cc-both":
            (
                segments,
                id_segments_both,
                title,
                duration,
                device,
                id_device_both,
            ) = fetch_youtube_captions_both(
                url,
                work_dir,
                args.clip_start,
                args.clip_end,
            )
            used_model = "youtube-cc-both"
        elif args.source in ("youtube-cc", "youtube-cc-id"):
            segments, title, duration, device = fetch_youtube_captions(
                url,
                work_dir,
                args.clip_start,
                args.clip_end,
                lang="id" if args.source == "youtube-cc-id" else "zh",
            )
            used_model = args.source
        else:
            ffmpeg_path = get_ffmpeg_path()
            audio_path, title, duration = download_audio(url, work_dir, ffmpeg_path)
            wav_path, offset = prepare_wav(
                audio_path,
                work_dir,
                ffmpeg_path,
                args.clip_start,
                args.clip_end,
            )
            segments, device = transcribe_audio(
                wav_path,
                args.model,
                offset,
                use_vad=not args.no_vad,
                context_hint=args.context,
            )
            used_model = args.model

    if args.translate_id and segments:
        segments = translate_segments_to_id(segments)

    srt_content = build_srt(segments, text_key="text")
    srt_id_content = build_srt(segments, text_key="meaning_id") if args.translate_id else ""
    elapsed = round(time.time() - t0, 2)

    if args.output_srt:
        out_path = Path(args.output_srt)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(srt_content, encoding="utf-8")
        log(f"Saved SRT to {out_path}")

    payload = {
        "title": title,
        "duration": duration,
        "model": used_model,
        "device": device,
        "idDevice": id_device_both,
        "elapsedSeconds": elapsed,
        "segmentCount": len(segments),
        "segments": segments,
        "idSegments": id_segments_both,
        "srt": srt_content,
        "srtId": srt_id_content,
    }

    if STREAM_MODE:
        emit_event({"type": "result", "data": payload})
    elif args.json:
        print(json.dumps(payload, ensure_ascii=False))
    else:
        if not args.output_srt:
            print(srt_content)
        log(f"Done! {len(segments)} segments in {elapsed}s using {args.model} ({device}).")

    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        err_msg = str(exc)
        log(f"ERROR: {err_msg}")
        if "--stream" in sys.argv:
            print(json.dumps({"type": "error", "error": err_msg}, ensure_ascii=False), flush=True)
        elif "--json" in sys.argv:
            print(json.dumps({"error": err_msg}, ensure_ascii=False), flush=True)
        sys.exit(1)
