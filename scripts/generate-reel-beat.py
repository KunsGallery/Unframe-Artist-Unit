"""Regenerate the original U.A.U. Beat Cut backing loop (FFmpeg AAC-LC)."""
import io, math, pathlib, struct, subprocess, wave
rate, seconds = 48000, 15
pcm = bytearray()
period = 60 / 108
for i in range(rate * seconds):
    t = i / rate - 2
    sample = 0
    if t >= 0:
        phase = t % period
        beat = int(t / period)
        tone = [174.61, 130.81, 146.83, 164.81][beat // 4 % 4]
        attack = min(1, phase * 420)
        sample = attack * (
            0.18 * math.sin(2 * math.pi * tone * phase) * math.exp(-11 * phase)
            + 0.23 * math.sin(2 * math.pi * (62 * phase + 2 * (1 - math.exp(-24 * phase)))) * math.exp(-30 * phase)
        )
    pcm.extend(struct.pack("<h", round(sample * 32767)))
wav = io.BytesIO()
with wave.open(wav, "wb") as buffer:
    buffer.setparams((1, 2, rate, 0, "NONE", "not compressed"))
    buffer.writeframes(pcm)
dest = pathlib.Path(__file__).resolve().parents[1] / "public/media/uau-reel-beat.aac"
subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "wav", "-i", "pipe:0", "-c:a", "aac", "-b:a", "80k", "-f", "adts", str(dest)], input=wav.getvalue(), check=True)
