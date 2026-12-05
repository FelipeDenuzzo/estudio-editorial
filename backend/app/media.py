import hashlib
import json
import os
import subprocess
from pathlib import Path
from typing import Any, Dict, Optional, Tuple
from PIL import Image, ImageOps

import pillow_heif
pillow_heif.register_heif_opener()

from backend.app.config import THUMBNAILS_DIR, PREVIEWS_DIR

SUPPORTED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".heic", ".webp"}
SUPPORTED_VIDEO_EXTENSIONS = {".mp4", ".mov"}
UNSUPPORTED_RAW_EXTENSIONS = {".cr2", ".nef", ".arw", ".dng"}

FFMPEG_PATH = "/usr/local/bin/ffmpeg"
FFPROBE_PATH = "/usr/local/bin/ffprobe"

class MediaProcessor:
    def __init__(self, thumbnails_dir: Optional[str] = None, previews_dir: Optional[str] = None):
        self.thumbnails_dir = Path(thumbnails_dir) if thumbnails_dir else THUMBNAILS_DIR
        self.previews_dir = Path(previews_dir) if previews_dir else PREVIEWS_DIR
        self.thumbnails_dir.mkdir(parents=True, exist_ok=True)
        self.previews_dir.mkdir(parents=True, exist_ok=True)

    def compute_sha256(self, file_path: str, chunk_size: int = 1024 * 1024) -> str:
        """Compute SHA-256 hash in chunks to conserve memory on large media files."""
        hasher = hashlib.sha256()
        with open(file_path, "rb") as f:
            while chunk := f.read(chunk_size):
                hasher.update(chunk)
        return hasher.hexdigest()

    def process_media(self, file_path: str, file_hash: Optional[str] = None) -> Dict[str, Any]:
        path = Path(file_path)
        ext = path.suffix.lower()

        if ext in UNSUPPORTED_RAW_EXTENSIONS:
            return {
                "status": "unsupported",
                "mime_type": f"image/x-raw-{ext.lstrip('.')}",
                "width": None,
                "height": None,
                "duration_seconds": None,
                "thumbnail_path": None,
                "error_message": f"Formato RAW ({ext}) não suportado nesta versão."
            }

        if ext in SUPPORTED_IMAGE_EXTENSIONS:
            return self._process_image(file_path, file_hash)
        elif ext in SUPPORTED_VIDEO_EXTENSIONS:
            return self._process_video(file_path, file_hash)
        else:
            return {
                "status": "unsupported",
                "mime_type": "application/octet-stream",
                "width": None,
                "height": None,
                "duration_seconds": None,
                "thumbnail_path": None,
                "error_message": f"Formato {ext} não é suportado pelo catálogo."
            }

    def _process_image(self, file_path: str, file_hash: Optional[str] = None) -> Dict[str, Any]:
        try:
            import mimetypes
            mime, _ = mimetypes.guess_type(file_path)
            if not mime:
                ext = Path(file_path).suffix.lower()
                mime = "image/heic" if ext == ".heic" else "image/jpeg"

            with Image.open(file_path) as img:
                # Transpose according to EXIF orientation to guarantee upright display
                img = ImageOps.exif_transpose(img) or img
                width, height = img.size

                # Generate thumbnail (~400px)
                th_hash = file_hash or self.compute_sha256(file_path)
                thumb_filename = f"{th_hash}_thumb.webp"
                thumb_target = self.thumbnails_dir / thumb_filename

                if not thumb_target.exists():
                    thumb_img = img.copy()
                    thumb_img.thumbnail((400, 400), Image.Resampling.LANCZOS)
                    if thumb_img.mode in ("RGBA", "LA") and mime == "image/jpeg":
                        thumb_img = thumb_img.convert("RGB")
                    thumb_img.save(str(thumb_target), format="WEBP", quality=85)

                return {
                    "status": "available",
                    "mime_type": mime,
                    "width": width,
                    "height": height,
                    "duration_seconds": None,
                    "thumbnail_path": str(thumb_target),
                    "error_message": None
                }
        except Exception as e:
            return {
                "status": "error",
                "mime_type": "image/unknown",
                "width": None,
                "height": None,
                "duration_seconds": None,
                "thumbnail_path": None,
                "error_message": f"Erro ao processar imagem: {str(e)}"
            }

    def _process_video(self, file_path: str, file_hash: Optional[str] = None) -> Dict[str, Any]:
        try:
            import io
            width, height, duration = self._get_video_info(file_path)
            th_hash = file_hash or self.compute_sha256(file_path)
            thumb_filename = f"{th_hash}_thumb.webp"
            thumb_target = self.thumbnails_dir / thumb_filename

            if not thumb_target.exists():
                # Pick a safe timestamp (e.g. 10% into video, up to 1.0s) to avoid seeking past EOF
                seek_time = min(1.0, max(0.0, (duration or 0.0) * 0.1))
                timestamp_str = f"{seek_time:.2f}"
                # Use ffmpeg to extract PNG frame into memory pipe, then Pillow encodes to WebP
                cmd = [
                    FFMPEG_PATH, "-y",
                    "-ss", timestamp_str,
                    "-i", file_path,
                    "-vframes", "1",
                    "-f", "image2pipe",
                    "-vcodec", "png",
                    "-"
                ]
                proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True)
                with Image.open(io.BytesIO(proc.stdout)) as frame_img:
                    thumb_img = frame_img.copy()
                    thumb_img.thumbnail((400, 400), Image.Resampling.LANCZOS)
                    thumb_img.save(str(thumb_target), format="WEBP", quality=85)

            ext = Path(file_path).suffix.lower()
            mime = "video/quicktime" if ext == ".mov" else "video/mp4"

            return {
                "status": "available",
                "mime_type": mime,
                "width": width,
                "height": height,
                "duration_seconds": duration,
                "thumbnail_path": str(thumb_target) if thumb_target.exists() else None,
                "error_message": None
            }
        except Exception as e:
            return {
                "status": "error",
                "mime_type": "video/unknown",
                "width": None,
                "height": None,
                "duration_seconds": None,
                "thumbnail_path": None,
                "error_message": f"Erro ao processar vídeo: {str(e)}"
            }

    def _get_video_info(self, file_path: str) -> Tuple[Optional[int], Optional[int], Optional[float]]:
        cmd = [
            FFPROBE_PATH,
            "-v", "error",
            "-select_streams", "v:0",
            "-show_entries", "stream=width,height,duration:stream_tags=rotate:format=duration",
            "-of", "json",
            file_path
        ]
        res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, check=True)
        data = json.loads(res.stdout)
        
        streams = data.get("streams", [])
        if not streams:
            return None, None, None

        stream = streams[0]
        width = stream.get("width")
        height = stream.get("height")
        
        # Check rotation metadata if present (90 or 270 degrees inverts dimensions)
        rotate = stream.get("tags", {}).get("rotate")
        if rotate in ("90", "270", 90, 270):
            width, height = height, width

        duration_val = stream.get("duration") or data.get("format", {}).get("duration")
        duration = float(duration_val) if duration_val is not None else None

        return width, height, duration

    def get_or_create_preview(self, file_path: str, file_hash: Optional[str] = None) -> Optional[str]:
        """On-demand preview (~1200px) for inspection drawer."""
        path = Path(file_path)
        ext = path.suffix.lower()
        if ext not in SUPPORTED_IMAGE_EXTENSIONS:
            # For videos, the thumbnail serves as the still preview
            meta = self.process_media(file_path, file_hash)
            return meta.get("thumbnail_path")

        th_hash = file_hash or self.compute_sha256(file_path)
        preview_filename = f"{th_hash}_preview.webp"
        preview_target = self.previews_dir / preview_filename

        if preview_target.exists():
            return str(preview_target)

        try:
            with Image.open(file_path) as img:
                img = ImageOps.exif_transpose(img) or img
                preview_img = img.copy()
                preview_img.thumbnail((1200, 1200), Image.Resampling.LANCZOS)
                preview_img.save(str(preview_target), format="WEBP", quality=88)
                return str(preview_target)
        except Exception:
            return None

media_processor = MediaProcessor()
