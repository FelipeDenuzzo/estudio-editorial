import hashlib
import json
import os
import subprocess
from pathlib import Path
from typing import List, Optional

from backend.app.config import BASE_DATA_DIR

FFMPEG_PATH = "/usr/local/bin/ffmpeg"
FFPROBE_PATH = "/usr/local/bin/ffprobe"
AI_CACHE_DIR = BASE_DATA_DIR / "ai_cache"

def ensure_ai_cache_dir() -> Path:
    AI_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    return AI_CACHE_DIR

def _get_video_duration(video_path: str) -> float:
    cmd = [
        FFPROBE_PATH,
        "-v", "error",
        "-show_entries", "format=duration",
        "-of", "json",
        video_path
    ]
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, check=True)
    data = json.loads(res.stdout)
    return float(data.get("format", {}).get("duration", 0.0))

def extract_audio_for_ai(video_path: str, output_dir: Optional[str] = None) -> str:
    """
    Extracts a lightweight 16kHz mono 64kbps MP3 audio from a heavy video file.
    Turns a 6GB 4K video into a ~5-15MB audio file in ~2 seconds.
    """
    out_dir = Path(output_dir) if output_dir else ensure_ai_cache_dir()
    out_dir.mkdir(parents=True, exist_ok=True)

    file_stem = Path(video_path).stem
    # Compute quick hash of path to cache
    path_hash = hashlib.md5(video_path.encode()).hexdigest()[:8]
    audio_filename = f"{file_stem}_{path_hash}_speech.mp3"
    audio_path = out_dir / audio_filename

    if audio_path.exists() and audio_path.stat().st_size > 0:
        return str(audio_path)

    cmd = [
        FFMPEG_PATH, "-y",
        "-i", video_path,
        "-vn",
        "-ac", "1",
        "-ar", "16000",
        "-b:a", "64k",
        str(audio_path)
    ]
    subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
    return str(audio_path)

def extract_keyframes_for_ai(video_path: str, num_frames: int = 5, output_dir: Optional[str] = None) -> List[str]:
    """
    Extracts small representative keyframes across the video duration so Gemini
    can 'see' what is being shown (e.g. Tarot cards, artwork, photography).
    """
    out_dir = Path(output_dir) if output_dir else ensure_ai_cache_dir()
    out_dir.mkdir(parents=True, exist_ok=True)

    try:
        duration = _get_video_duration(video_path)
    except Exception:
        duration = 5.0

    if duration <= 1.0:
        timestamps = [0.0]
    else:
        step = duration / (num_frames + 1)
        timestamps = [step * (i + 1) for i in range(num_frames)]

    file_stem = Path(video_path).stem
    path_hash = hashlib.md5(video_path.encode()).hexdigest()[:8]
    frame_paths = []

    for idx, ts in enumerate(timestamps):
        frame_name = f"{file_stem}_{path_hash}_kf_{idx}.jpg"
        frame_path = out_dir / frame_name
        if not frame_path.exists() or frame_path.stat().st_size == 0:
            cmd = [
                FFMPEG_PATH, "-y",
                "-ss", f"{ts:.2f}",
                "-i", video_path,
                "-vframes", "1",
                "-vf", "scale='min(640,iw)':-1",
                "-q:v", "5",
                str(frame_path)
            ]
            subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)

        if frame_path.exists() and frame_path.stat().st_size > 0:
            frame_paths.append(str(frame_path))

    return frame_paths
