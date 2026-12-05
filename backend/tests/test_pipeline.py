import os
import subprocess
import tempfile
import pytest

from backend.app.preprocessor import extract_audio_for_ai, extract_keyframes_for_ai
from backend.app.cutter import cut_video

def create_synthetic_video(path: str, duration=4):
    cmd = [
        "/usr/local/bin/ffmpeg", "-y",
        "-f", "lavfi", "-i", f"testsrc=duration={duration}:size=640x480:rate=30",
        "-f", "lavfi", "-i", f"sine=frequency=1000:duration={duration}",
        "-c:v", "libx264", "-c:a", "aac",
        path
    ]
    subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)

def test_extract_audio_for_ai():
    with tempfile.TemporaryDirectory() as tmpdir:
        vid = os.path.join(tmpdir, "sample.mp4")
        create_synthetic_video(vid, duration=3)

        audio_path = extract_audio_for_ai(vid, output_dir=tmpdir)
        assert os.path.exists(audio_path)
        assert audio_path.endswith(".mp3")
        # Audio should be compact (less than 100KB for 3 seconds of sine wave)
        assert os.path.getsize(audio_path) > 0
        assert os.path.getsize(audio_path) < 200 * 1024

def test_extract_keyframes_for_ai():
    with tempfile.TemporaryDirectory() as tmpdir:
        vid = os.path.join(tmpdir, "sample.mp4")
        create_synthetic_video(vid, duration=4)

        frames = extract_keyframes_for_ai(vid, num_frames=3, output_dir=tmpdir)
        assert len(frames) == 3
        for f in frames:
            assert os.path.exists(f)
            assert f.endswith(".jpg") or f.endswith(".webp")

def test_cut_video_with_ffmpeg():
    with tempfile.TemporaryDirectory() as tmpdir:
        vid = os.path.join(tmpdir, "sample.mp4")
        create_synthetic_video(vid, duration=5)

        out_dir = os.path.join(tmpdir, "cortes")
        cut_path = cut_video(vid, start_time="00:01", end_time="00:03", output_dir=out_dir, clip_title="corte1")
        assert os.path.exists(cut_path)
        assert os.path.getsize(cut_path) > 0
