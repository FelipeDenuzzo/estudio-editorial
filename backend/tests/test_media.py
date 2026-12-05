import os
import subprocess
import tempfile
import pytest
from PIL import Image
import pillow_heif
pillow_heif.register_heif_opener()

from backend.app.media import (
    MediaProcessor,
    SUPPORTED_IMAGE_EXTENSIONS,
    SUPPORTED_VIDEO_EXTENSIONS,
    UNSUPPORTED_RAW_EXTENSIONS
)

def create_synthetic_image(path: str, size=(800, 600), color="blue"):
    img = Image.new("RGB", size, color=color)
    img.save(path)

def create_synthetic_video(path: str, duration=1, size=(640, 480)):
    # Use ffmpeg to generate a 1-second synthetic video
    cmd = [
        "/usr/local/bin/ffmpeg", "-y",
        "-f", "lavfi", "-i", f"color=c=red:s={size[0]}x{size[1]}:d={duration}",
        "-c:v", "libx264", "-pix_fmt", "yuv420p",
        path
    ]
    subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)

def test_supported_extensions():
    assert ".jpg" in SUPPORTED_IMAGE_EXTENSIONS
    assert ".jpeg" in SUPPORTED_IMAGE_EXTENSIONS
    assert ".png" in SUPPORTED_IMAGE_EXTENSIONS
    assert ".heic" in SUPPORTED_IMAGE_EXTENSIONS
    assert ".webp" in SUPPORTED_IMAGE_EXTENSIONS

    assert ".mp4" in SUPPORTED_VIDEO_EXTENSIONS
    assert ".mov" in SUPPORTED_VIDEO_EXTENSIONS

    assert ".cr2" in UNSUPPORTED_RAW_EXTENSIONS
    assert ".nef" in UNSUPPORTED_RAW_EXTENSIONS
    assert ".arw" in UNSUPPORTED_RAW_EXTENSIONS
    assert ".dng" in UNSUPPORTED_RAW_EXTENSIONS

def test_image_metadata_and_thumbnail():
    with tempfile.TemporaryDirectory() as tmpdir:
        thumbs_dir = os.path.join(tmpdir, "thumbs")
        processor = MediaProcessor(thumbnails_dir=thumbs_dir, previews_dir=thumbs_dir)

        img_path = os.path.join(tmpdir, "test.png")
        create_synthetic_image(img_path, size=(1200, 800), color="green")

        meta = processor.process_media(img_path)
        assert meta["status"] == "available"
        assert meta["mime_type"] == "image/png"
        assert meta["width"] == 1200
        assert meta["height"] == 800
        assert meta["duration_seconds"] is None
        assert meta["thumbnail_path"] is not None
        assert os.path.exists(meta["thumbnail_path"])

        # Check thumbnail size <= 400px
        with Image.open(meta["thumbnail_path"]) as thumb:
            assert max(thumb.size) <= 400

def test_heic_image_processing():
    with tempfile.TemporaryDirectory() as tmpdir:
        thumbs_dir = os.path.join(tmpdir, "thumbs")
        processor = MediaProcessor(thumbnails_dir=thumbs_dir, previews_dir=thumbs_dir)

        heic_path = os.path.join(tmpdir, "test.heic")
        img = Image.new("RGB", (600, 450), color="teal")
        img.save(heic_path, format="HEIF")

        meta = processor.process_media(heic_path)
        assert meta["status"] == "available"
        assert "heic" in meta["mime_type"] or "heif" in meta["mime_type"]
        assert meta["width"] == 600
        assert meta["height"] == 450
        assert meta["thumbnail_path"] is not None
        assert os.path.exists(meta["thumbnail_path"])

        with Image.open(meta["thumbnail_path"]) as thumb:
            assert max(thumb.size) <= 400

def test_video_metadata_and_thumbnail():
    with tempfile.TemporaryDirectory() as tmpdir:
        thumbs_dir = os.path.join(tmpdir, "thumbs")
        processor = MediaProcessor(thumbnails_dir=thumbs_dir, previews_dir=thumbs_dir)

        vid_path = os.path.join(tmpdir, "test.mp4")
        create_synthetic_video(vid_path, duration=1, size=(640, 480))

        meta = processor.process_media(vid_path)
        assert meta["status"] == "available"
        assert "video" in meta["mime_type"]
        assert meta["width"] == 640
        assert meta["height"] == 480
        assert meta["duration_seconds"] is not None
        assert 0.8 <= meta["duration_seconds"] <= 1.5
        assert meta["thumbnail_path"] is not None
        assert os.path.exists(meta["thumbnail_path"])

def test_raw_format_handling():
    with tempfile.TemporaryDirectory() as tmpdir:
        processor = MediaProcessor(thumbnails_dir=tmpdir, previews_dir=tmpdir)
        raw_path = os.path.join(tmpdir, "photo.cr2")
        with open(raw_path, "wb") as f:
            f.write(b"FAKE_RAW_DATA")

        meta = processor.process_media(raw_path)
        assert meta["status"] == "unsupported"
        assert "RAW" in meta["error_message"]
        assert meta["thumbnail_path"] is None

def test_ondemand_preview():
    with tempfile.TemporaryDirectory() as tmpdir:
        thumbs_dir = os.path.join(tmpdir, "thumbs")
        previews_dir = os.path.join(tmpdir, "previews")
        processor = MediaProcessor(thumbnails_dir=thumbs_dir, previews_dir=previews_dir)

        img_path = os.path.join(tmpdir, "large.jpg")
        create_synthetic_image(img_path, size=(2400, 1600), color="purple")

        preview_path = processor.get_or_create_preview(img_path)
        assert preview_path is not None
        assert os.path.exists(preview_path)
        with Image.open(preview_path) as prev:
            assert max(prev.size) <= 1200
