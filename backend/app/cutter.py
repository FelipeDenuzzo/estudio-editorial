import os
import re
import subprocess
from pathlib import Path
from typing import Optional

from backend.app.config import BASE_DATA_DIR
from backend.app.icloud import is_icloud_path, ensure_icloud_downloaded, evict_icloud_file

FFMPEG_PATH = "/usr/local/bin/ffmpeg"
DEFAULT_CUTS_DIR = BASE_DATA_DIR / "cortes"

def ensure_cuts_dir() -> Path:
    DEFAULT_CUTS_DIR.mkdir(parents=True, exist_ok=True)
    return DEFAULT_CUTS_DIR

def sanitize_filename(name: str) -> str:
    # Remove special chars and spaces
    clean = re.sub(r"[^\w\s-]", "", name).strip().lower()
    return re.sub(r"[-\s]+", "_", clean)

def cut_video(
    video_path: str,
    start_time: str,
    end_time: str,
    output_dir: Optional[str] = None,
    clip_title: Optional[str] = None
) -> str:
    """
    Cuts a segment from the original video on disk using FFmpeg.
    Ensures exact keyframe cuts for Reels/Stories and saves into cuts directory.
    """
    file_stem = Path(video_path).stem
    if output_dir:
        out_dir = Path(output_dir)
    elif clip_title and clip_title not in ("corte", "corte_montado"):
        clean_theme = re.sub(r'[\/\\:\*\?\"<>\|]', ' - ', clip_title).strip(' -_') or sanitize_filename(file_stem)
        out_dir = ensure_cuts_dir() / clean_theme
    else:
        out_dir = ensure_cuts_dir() / sanitize_filename(file_stem)
    out_dir.mkdir(parents=True, exist_ok=True)

    title_part = sanitize_filename(clip_title) if clip_title else "corte"
    clean_start = start_time.replace(":", "m") + "s"
    clean_end = end_time.replace(":", "m") + "s"

    output_filename = f"{file_stem}_{title_part}_{clean_start}_a_{clean_end}.mp4"
    output_path = out_dir / output_filename

    is_cloud = is_icloud_path(video_path)
    if is_cloud:
        ensure_icloud_downloaded(video_path)

    try:
        # Accurate fast cut:
        # -ss before -i for fast seek, then re-encode fast with libx264 for exact keyframe cut
        cmd = [
            FFMPEG_PATH, "-y",
            "-ss", start_time,
            "-to", end_time,
            "-i", video_path,
            "-c:v", "libx264",
            "-preset", "veryfast",
            "-crf", "19",
            "-c:a", "aac",
            "-b:a", "192k",
            str(output_path)
        ]
        subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
        return str(output_path)
    finally:
        if is_cloud:
            evict_icloud_file(video_path)
