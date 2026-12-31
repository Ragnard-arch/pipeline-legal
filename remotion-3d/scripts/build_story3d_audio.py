"""Build the StoryReel3D multi-speaker dialogue, word-synced captions, SFX and final -14 LUFS mix."""
from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import math
import random
import re
import subprocess
import sys
import wave
from pathlib import Path

import edge_tts

ROOT = Path(__file__).resolve().parents[1]
AUDIO_DIR = ROOT / "public" / "audio" / "story3d"
VOICE_DIR = AUDIO_DIR / "voice"
SFX_DIR = AUDIO_DIR / "sfx"
TIMELINE_PATH = ROOT / "src" / "story3d-timeline.json"
COPY_PATH = ROOT / "src" / "copy.json"
CAPTIONS_PATH = ROOT / "src" / "story3d-captions.json"
PREMASTER_PATH = AUDIO_DIR / "premaster.wav"
MIX_PATH = AUDIO_DIR / "mix.wav"
PROGRESS_PATH = ROOT / "out" / "story3d-tts-progress.json"
SR = 48000


def write_stereo_wav(path: Path, left: list[float], right: list[float]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    peak = max(1.0, max(abs(v) for v in left), max(abs(v) for v in right))
    scale = 1.0 / peak if peak > 0.98 else 1.0
    frames = bytearray()
    for l_val, r_val in zip(left, right):
        l_out = max(-1.0, min(1.0, l_val * scale))
        r_out = max(-1.0, min(1.0, r_val * scale))
        frames += int(l_out * 32767).to_bytes(2, "little", signed=True)
        frames += int(r_out * 32767).to_bytes(2, "little", signed=True)
    with wave.open(str(path), "wb") as handle:
        handle.setnchannels(2)
        handle.setsampwidth(2)
        handle.setframerate(SR)
        handle.writeframes(frames)


def synth_phone_buzz(path: Path) -> None:
    duration = 0.62
    count = int(duration * SR)
    left = [0.0] * count
    right = [0.0] * count
    rng = random.Random(7)
    pulses = [(0.02, 0.20), (0.29, 0.47)]
    for i in range(count):
        t = i / SR
        env = 0.0
        for start, end in pulses:
            if start <= t <= end:
                local = t - start
                span = end - start
                edge = min(1.0, local / 0.012, (span - local) / 0.018)
                env = max(env, max(0.0, edge))
        if env <= 0.0:
            continue
        carrier = (
            0.55 * math.sin(2.0 * math.pi * 164.0 * t)
            + 0.24 * math.sin(2.0 * math.pi * 328.0 * t + 0.4)
            + 0.11 * math.sin(2.0 * math.pi * 492.0 * t + 1.1)
            + 0.08 * math.sin(2.0 * math.pi * 82.0 * t)
        )
        tremolo = 0.82 + 0.18 * math.sin(2.0 * math.pi * 27.0 * t)
        grit = (rng.random() - 0.5) * 0.05
        value = (carrier * tremolo + grit) * env * 0.72
        left[i] = value * 0.92
        right[i] = value
    write_stereo_wav(path, left, right)


def synth_warm_bloom(path: Path) -> None:
    duration = 3.1
    count = int(duration * SR)
    left = [0.0] * count
    right = [0.0] * count
    minor = [(110.0, 0.28), (130.81, 0.2), (164.81, 0.2), (220.0, 0.18), (261.63, 0.17), (329.63, 0.14)]
    major = [(110.0, 0.3), (164.81, 0.2), (220.0, 0.18), (277.18, 0.22), (329.63, 0.16), (440.0, 0.17), (659.25, 0.08)]
    rng = random.Random(11)
    for i in range(count):
        t = i / SR
        attack = min(1.0, t / 0.55)
        release = min(1.0, max(0.0, (duration - t) / 1.25))
        swell = attack * attack * (3.0 - 2.0 * attack) * release * release
        major_mix = max(0.0, min(1.0, (t - 0.55) / 1.05))
        major_mix = major_mix * major_mix * (3.0 - 2.0 * major_mix)
        l_val = 0.0
        r_val = 0.0
        for freq, amp in minor:
            fade = 1.0 - 0.72 * major_mix if freq in (130.81, 261.63) else 1.0
            phase = 2.0 * math.pi * freq * t
            l_val += amp * fade * math.sin(phase + 0.12 * math.sin(2.0 * math.pi * 0.31 * t))
            r_val += amp * fade * math.sin(phase + 0.18 + 0.12 * math.sin(2.0 * math.pi * 0.27 * t + 1.0))
        for freq, amp in major:
            phase = 2.0 * math.pi * freq * t
            shimmer = 1.0 + 0.08 * math.sin(2.0 * math.pi * 4.2 * t + freq * 0.01)
            l_val += amp * major_mix * shimmer * math.sin(phase + 0.1 * math.sin(2.0 * math.pi * 0.23 * t))
            r_val += amp * major_mix * shimmer * math.sin(phase + 0.22 + 0.1 * math.sin(2.0 * math.pi * 0.29 * t + 0.8))
        air = (rng.random() - 0.5) * 0.012
        value = (l_val + air) * swell * 0.62
        left[i] = value
        right[i] = (r_val + air) * swell * 0.62
    write_stereo_wav(path, left, right)


def synthesize_custom_sfx() -> None:
    SFX_DIR.mkdir(parents=True, exist_ok=True)
    synth_phone_buzz(SFX_DIR / "phone-buzz.wav")
    synth_warm_bloom(SFX_DIR / "warm-bloom.wav")


def norm_token(token: str) -> str:
    return re.sub(r"[^a-z0-9']", "", token.lower())


def tokens_of(text: str) -> list[str]:
    return [t for t in (norm_token(part) for part in re.split(r"[^A-Za-z0-9']+", text)) if t]


async def stream_once_async(text: str, voice: str, rate: str, pitch: str) -> tuple[bytes, list[dict]]:
    communicate = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, boundary="WordBoundary")
    audio = bytearray()
    words: list[dict] = []
    async for chunk in communicate.stream():
        kind = chunk.get("type")
        if kind == "audio":
            audio.extend(chunk["data"])
        elif kind == "WordBoundary":
            words.append(
                {
                    "word": chunk.get("text", ""),
                    "startMs": round(chunk["offset"] / 10_000, 1),
                    "endMs": round((chunk["offset"] + chunk["duration"]) / 10_000, 1),
                }
            )
    return bytes(audio), words


async def stream_with_retry_async(text: str, voice: str, rate: str, pitch: str) -> tuple[bytes, list[dict]]:
    last_error: Exception | None = None
    for attempt in range(5):
        try:
            audio, words = await stream_once_async(text, voice, rate, pitch)
            if audio and words:
                return audio, words
            last_error = RuntimeError("empty audio or word boundaries")
        except Exception as error:  # network / service hiccups
            last_error = error
        print(f"    retry {attempt + 1}: {last_error}", flush=True)
        await asyncio.sleep(1.2 + attempt * 1.0)
    raise RuntimeError(f"Edge TTS failed for {text!r} at {rate}: {last_error}")


def load_progress() -> dict:
    if PROGRESS_PATH.exists():
        try:
            data = json.loads(PROGRESS_PATH.read_text(encoding="utf-8"))
            if isinstance(data, dict) and isinstance(data.get("lines"), dict):
                return data
        except Exception:
            pass
    return {"lines": {}, "scenes": {}}


def save_progress(progress: dict) -> None:
    PROGRESS_PATH.parent.mkdir(parents=True, exist_ok=True)
    PROGRESS_PATH.write_text(json.dumps(progress, indent=2, ensure_ascii=False), encoding="utf-8")


def line_cache_key(scene_id: str, index: int, line: dict, spec: dict, rate_num: int) -> str:
    payload = "|".join(
        [
            scene_id,
            str(index),
            spec["voice"],
            spec.get("pitch", "+0Hz"),
            line["speaker"],
            line.get("tts", line["text"]),
            f"{rate_num:+d}",
        ]
    )
    return hashlib.sha1(payload.encode("utf-8")).hexdigest()


async def ensure_line(
    scene_id: str,
    index: int,
    line: dict,
    scene: dict,
    characters: dict,
    rate_num: int,
    progress: dict,
    force_tts: bool,
) -> dict:
    speaker = line["speaker"]
    if speaker not in characters:
        raise RuntimeError(f"{scene_id}: unknown speaker {speaker!r}")
    spec = characters[speaker]
    key = line_cache_key(scene_id, index, line, spec, rate_num)
    audio_path = VOICE_DIR / f"{scene_id}-{index}-{key[:8]}.mp3"
    cached = progress["lines"].get(key)
    if not force_tts and cached and audio_path.exists():
        return cached

    rate = f"{rate_num:+d}%"
    pitch = spec.get("pitch", "+0Hz")
    tts_text = line.get("tts", line["text"])
    audio, words = await stream_with_retry_async(tts_text, spec["voice"], rate, pitch)
    if not words:
        raise RuntimeError(f"{scene_id}[{index}]: no word boundaries for {tts_text!r}")
    audio_path.write_bytes(audio)
    spoken_end = words[-1]["endMs"] / 1000.0
    entry = {
        "scene": scene_id,
        "index": index,
        "speaker": speaker,
        "text": line["text"],
        "tts": tts_text,
        "voice": spec["voice"],
        "pitch": pitch,
        "rate": rate,
        "ratePercent": rate_num,
        "audio": f"audio/story3d/voice/{audio_path.name}",
        "words": words,
        "spokenEndSec": round(spoken_end, 3),
        "audioDurationSec": round(max(spoken_end, len(audio) / 16000.0), 3),
    }
    progress["lines"][key] = entry
    return entry


def finalize_scene(
    scene: dict,
    copy_scene: dict,
    characters: dict,
    fps: int,
    rate_num: int,
    line_results: list[dict],
    gap_ms: float,
) -> dict:
    scene_id = scene["id"]
    start_frame = scene["startFrame"]
    duration_frames = scene["durationInFrames"]
    delay_frames = scene["voDelayFrames"]
    tail_frames = scene["tailFrames"]
    max_fit_sec = (duration_frames - delay_frames - tail_frames) / fps
    scene_start_ms = start_frame / fps * 1000.0
    scene_end_ms = (start_frame + duration_frames) / fps * 1000.0
    first_start_ms = (start_frame + delay_frames) / fps * 1000.0

    starts: list[float] = []
    cursor = first_start_ms
    for result in line_results:
        starts.append(cursor)
        cursor = cursor + result["spokenEndSec"] * 1000.0 + gap_ms

    absolute_words: list[dict] = []
    lines: list[dict] = []
    phrases: list[dict] = []
    for index, (line, result, start_ms) in enumerate(zip(copy_scene["dialogue"], line_results, starts)):
        voice_end_ms = start_ms + result["spokenEndSec"] * 1000.0
        start_word = len(absolute_words)
        for word in result["words"]:
            absolute_words.append(
                {
                    "word": word["word"],
                    "startMs": round(start_ms + word["startMs"], 1),
                    "endMs": round(start_ms + word["endMs"], 1),
                    "speaker": line["speaker"],
                    "phrase": line["text"],
                }
            )
        end_word = len(absolute_words) - 1
        next_start_ms = starts[index + 1] if index + 1 < len(starts) else scene_end_ms
        phrase_start = max(scene_start_ms + 8.0, start_ms - 55.0)
        phrase_end = min(scene_end_ms - 8.0, max(voice_end_ms + 70.0, min(next_start_ms - 14.0, voice_end_ms + 260.0)))
        if index + 1 < len(starts):
            phrase_end = min(phrase_end, next_start_ms - 12.0)
        phrase_end = max(phrase_end, voice_end_ms + 35.0)
        phrases.append(
            {
                "text": line["text"],
                "speaker": line["speaker"],
                "lineIndex": index,
                "startMs": round(phrase_start, 1),
                "endMs": round(phrase_end, 1),
                "startWord": start_word,
                "endWord": end_word,
            }
        )
        lines.append(
            {
                "speaker": line["speaker"],
                "text": line["text"],
                "audio": result["audio"],
                "startMs": round(start_ms, 1),
                "endMs": round(voice_end_ms, 1),
                "voiceStartMs": round(start_ms, 1),
                "voiceEndMs": round(voice_end_ms, 1),
                "rate": result["rate"],
                "ratePercent": result["ratePercent"],
                "words": [
                    {
                        "word": word["word"],
                        "startMs": round(start_ms + word["startMs"], 1),
                        "endMs": round(start_ms + word["endMs"], 1),
                        "speaker": line["speaker"],
                        "phrase": line["text"],
                    }
                    for word in result["words"]
                ],
            }
        )

    return {
        "startFrame": start_frame,
        "durationInFrames": duration_frames,
        "ratePercent": rate_num,
        "rate": f"{rate_num:+d}%",
        "voiceStartMs": round(starts[0], 1),
        "voiceEndMs": round(starts[-1] + line_results[-1]["spokenEndSec"] * 1000.0, 1),
        "allowedSec": round(max_fit_sec, 3),
        "sceneStartMs": round(scene_start_ms, 1),
        "sceneEndMs": round(scene_end_ms, 1),
        "lines": lines,
        "words": absolute_words,
        "phrases": phrases,
    }


def generate_voice_and_captions(timeline: dict, copy: dict, force_tts: bool = False) -> dict:
    fps = timeline["fps"]
    characters = timeline["characters"]
    VOICE_DIR.mkdir(parents=True, exist_ok=True)
    progress = load_progress()
    scene_entries: dict[str, dict] = {}

    async def solve_scene(scene: dict) -> None:
        scene_id = scene["id"]
        copy_scene = copy["story3d"]["scenes"][scene_id]
        dialogue = copy_scene["dialogue"]
        gap_ms = scene.get("lineGapFrames", 7) / fps * 1000.0
        max_fit_sec = (scene["durationInFrames"] - scene["voDelayFrames"] - scene["tailFrames"]) / fps
        base_rate = int(scene["targetRate"])
        max_rate = int(scene.get("maxRate", base_rate))
        chosen: tuple[int, list[dict]] | None = None
        for rate_num in range(base_rate, max_rate + 1, 2):
            print(f"  {scene_id}: trying {rate_num:+d}% (limit {max_fit_sec:.2f}s, {len(dialogue)} lines)", flush=True)
            results = await asyncio.gather(
                *(
                    ensure_line(scene_id, index, line, scene, characters, rate_num, progress, force_tts)
                    for index, line in enumerate(dialogue)
                )
            )
            save_progress(progress)
            required = sum(result["spokenEndSec"] for result in results) + (len(results) - 1) * gap_ms / 1000.0
            print(
                "    "
                + " | ".join(f"{result['speaker']} {result['spokenEndSec']:.2f}s" for result in results)
                + f" => {required:.2f}s",
                flush=True,
            )
            if required + 0.02 <= max_fit_sec:
                chosen = (rate_num, results)
                break
        if chosen is None:
            raise RuntimeError(f"{scene_id}: dialogue does not fit {max_fit_sec:.2f}s at rates {base_rate}%..{max_rate}%")
        rate_num, results = chosen
        entry = finalize_scene(scene, copy_scene, characters, fps, rate_num, results, gap_ms)
        scene_entries[scene_id] = entry
        progress["scenes"][scene_id] = {
            "ratePercent": rate_num,
            "voiceEndMs": entry["voiceEndMs"],
            "sceneEndMs": entry["sceneEndMs"],
        }
        save_progress(progress)
        print(
            f"  DONE {scene_id:6s} rate {rate_num:+d}% | {len(dialogue)} lines | voice end "
            f"{entry['voiceEndMs'] / 1000.0:5.2f}s of {entry['sceneEndMs'] / 1000.0:5.2f}s "
            f"(allowed {max_fit_sec:.2f}s)",
            flush=True,
        )

    print(f"Generating {len(timeline['scenes'])} dialogue scene(s) with Edge TTS...", flush=True)
    for scene in timeline["scenes"]:
        asyncio.run(solve_scene(scene))

    payload = {
        "fps": fps,
        "timingSource": "word-boundary",
        "characters": {
            key: {
                "name": spec.get("name", key.upper()),
                "voice": spec["voice"],
                "pitch": spec.get("pitch", "+0Hz"),
                "volume": spec.get("volume", 1.0),
            }
            for key, spec in characters.items()
        },
        "scenes": {},
    }
    for scene in timeline["scenes"]:
        payload["scenes"][scene["id"]] = scene_entries[scene["id"]]
    CAPTIONS_PATH.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {CAPTIONS_PATH.relative_to(ROOT)}")
    return payload


def resolve_sfx_cues(timeline: dict, captions: dict) -> list[dict]:
    fps = timeline["fps"]
    cues: list[dict] = []
    for scene in timeline["scenes"]:
        scene_id = scene["id"]
        scene_caps = captions["scenes"][scene_id]
        for cue in scene.get("sfx", []):
            if "atWord" in cue:
                target = norm_token(cue["atWord"])
                speaker = cue.get("speaker")
                word = next(
                    (
                        item
                        for item in scene_caps["words"]
                        if norm_token(item["word"]) == target and (speaker is None or item["speaker"] == speaker)
                    ),
                    None,
                )
                if word is None:
                    print(f"WARNING: atWord {cue['atWord']!r} not found in {scene_id}; using scene start", file=sys.stderr)
                    global_frame = scene["startFrame"] + int(cue.get("offsetFrames", 0))
                else:
                    global_frame = round(word["startMs"] / 1000.0 * fps) + int(cue.get("offsetFrames", 0))
            else:
                global_frame = scene["startFrame"] + int(cue["frame"])
            cues.append(
                {
                    "scene": scene_id,
                    "frame": global_frame,
                    "file": str(SFX_DIR / cue["file"]),
                    "name": cue["file"],
                    "gain": float(cue["gain"]),
                }
            )
    return cues


def run_ffmpeg(args: list[str]) -> subprocess.CompletedProcess:
    return subprocess.run(["ffmpeg", "-hide_banner", "-nostats", *args], capture_output=True, text=True)


def measure_loudness(path: Path) -> dict:
    result = run_ffmpeg(["-i", str(path), "-af", "loudnorm=I=-14:TP=-1.2:LRA=9:print_format=json", "-f", "null", "-"])
    matches = re.findall(r"\{[^{}]*\"input_i\"[\s\S]*?\}", result.stderr)
    if not matches:
        raise RuntimeError(f"Could not parse loudness measurement:\n{result.stderr[-1200:]}")
    return json.loads(matches[-1])


def build_mix(timeline: dict, captions: dict) -> None:
    fps = timeline["fps"]
    total_sec = timeline["totalFrames"] / fps
    music = timeline["music"]
    music_path = AUDIO_DIR / music["file"]
    characters = timeline["characters"]
    inputs: list[str] = ["-i", str(music_path)]
    graph: list[str] = []
    voice_labels: list[str] = []
    sfx_labels: list[str] = []

    for scene in timeline["scenes"]:
        scene_id = scene["id"]
        scene_caps = captions["scenes"][scene_id]
        for line_index, line in enumerate(scene_caps["lines"]):
            voice_path = ROOT / "public" / line["audio"]
            input_index = len(inputs) // 2
            inputs.extend(["-i", str(voice_path)])
            delay_ms = round(line["startMs"])
            volume = float(characters[line["speaker"]].get("volume", 1.0))
            label = f"v_{scene_id}_{line_index}"
            graph.append(
                f"[{input_index}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,"
                f"adelay={delay_ms}:all=1,volume={volume:.3f}[{label}]"
            )
            voice_labels.append(f"[{label}]")

    cues = resolve_sfx_cues(timeline, captions)
    for index, cue in enumerate(cues):
        input_index = len(inputs) // 2
        inputs.extend(["-i", cue["file"]])
        delay_ms = round(cue["frame"] / fps * 1000.0)
        label = f"s{index}"
        graph.append(
            f"[{input_index}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,"
            f"volume={cue['gain']:.3f},adelay={delay_ms}:all=1[{label}]"
        )
        sfx_labels.append(f"[{label}]")

    graph.append(
        "".join(voice_labels)
        + f"amix=inputs={len(voice_labels)}:normalize=0:duration=longest,"
        + "asplit=2[voice_mix][voice_sc]"
    )
    graph.append(
        "".join(sfx_labels)
        + f"amix=inputs={len(sfx_labels)}:normalize=0:duration=longest[sfx_mix]"
    )
    fade_out_start = max(0.0, total_sec - float(music["fadeOutSec"]))
    graph.append(
        f"[0:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume={music['gain']:.3f},"
        f"atrim=0:{total_sec:.3f},asetpts=N/SR/TB,"
        f"afade=t=in:st=0:d={music['fadeInSec']:.2f},"
        f"afade=t=out:st={fade_out_start:.2f}:d={music['fadeOutSec']:.2f}[music_base]"
    )
    graph.append(
        "[music_base][voice_sc]sidechaincompress=threshold=0.035:ratio=5:attack=18:release=320:makeup=1[mduck]"
    )
    graph.append(
        "[voice_mix][sfx_mix][mduck]amix=inputs=3:normalize=0:duration=longest,"
        f"apad,atrim=0:{total_sec:.3f},asetpts=N/SR/TB[out]"
    )

    premaster = run_ffmpeg(
        [
            "-y",
            *inputs,
            "-filter_complex",
            ";".join(graph),
            "-map",
            "[out]",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-c:a",
            "pcm_f32le",
            str(PREMASTER_PATH),
        ]
    )
    if premaster.returncode != 0:
        raise RuntimeError(f"premaster ffmpeg failed:\n{premaster.stderr[-3000:]}")

    measured = measure_loudness(PREMASTER_PATH)
    final = run_ffmpeg(
        [
            "-y",
            "-i",
            str(PREMASTER_PATH),
            "-af",
            (
                "loudnorm=I=-14:TP=-1.2:LRA=9:linear=true"
                f":measured_I={measured['input_i']}:measured_TP={measured['input_tp']}"
                f":measured_LRA={measured['input_lra']}:measured_thresh={measured['input_thresh']}"
                f":offset={measured['target_offset']},aresample=48000"
            ),
            "-ar",
            "48000",
            "-ac",
            "2",
            "-c:a",
            "pcm_s16le",
            str(MIX_PATH),
        ]
    )
    if final.returncode != 0:
        raise RuntimeError(f"final loudnorm ffmpeg failed:\n{final.stderr[-3000:]}")

    final_measure = measure_loudness(MIX_PATH)
    print(f"Premaster loudness: {measured['input_i']} LUFS (TP {measured['input_tp']} dBTP)")
    print(f"Final mix loudness: {final_measure['input_i']} LUFS (TP {final_measure['input_tp']} dBTP)")
    print(f"Wrote {MIX_PATH.relative_to(ROOT)} with {len(voice_labels)} voice lines and {len(cues)} SFX cues")


def print_voice_gap_report(captions: dict) -> None:
    scenes = [captions["scenes"][scene_id] for scene_id in captions["scenes"]]
    max_gap = 0.0
    for index in range(len(scenes) - 1):
        gap = (scenes[index + 1]["voiceStartMs"] - scenes[index]["voiceEndMs"]) / 1000.0
        max_gap = max(max_gap, gap)
    within_gaps = []
    for scene_id, scene in captions["scenes"].items():
        words = scene["words"]
        for index in range(len(words) - 1):
            gap = (words[index + 1]["startMs"] - words[index]["endMs"]) / 1000.0
            if gap > 0.45:
                within_gaps.append(
                    (scene_id, words[index]["word"], words[index + 1]["word"], round(gap, 2))
                )
        max_gap = max(max_gap, (scene["voiceStartMs"] - scene["sceneStartMs"]) / 1000.0)
    print(f"Largest narration gap: {max_gap:.3f}s")
    if within_gaps:
        print(f"Within-scene pauses > 0.45s: {within_gaps}")
    else:
        print("Within-scene pauses > 0.45s: none")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--skip-mix", action="store_true")
    parser.add_argument("--force-tts", action="store_true")
    args = parser.parse_args()
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    timeline = json.loads(TIMELINE_PATH.read_text(encoding="utf-8"))
    copy = json.loads(COPY_PATH.read_text(encoding="utf-8"))
    synthesize_custom_sfx()
    captions = generate_voice_and_captions(timeline, copy, force_tts=args.force_tts)
    print_voice_gap_report(captions)
    if not args.skip_mix:
        build_mix(timeline, captions)
    return 0


if __name__ == "__main__":
    sys.exit(main())
