"""미리 녹음된 고품질 음성(MP3) 만들기.

  pip install edge-tts
  node tools/collect_texts.js
  python tools/build_audio.py            # 없는 문장만 새로 만듦
  python tools/build_audio.py --voice ko-KR-InJoonNeural   # 남성 목소리 (목소리를 바꾸면 audio/ 를 비우고 다시)

Microsoft Edge 온라인 신경망 음성(edge-tts)을 사용합니다.
"""
import argparse
import asyncio
import json
import os
import sys

import edge_tts

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "audio")


async def make(sem, item, voice, rate, stats):
    path = os.path.join(OUT, item["key"] + ".mp3")
    if os.path.exists(path) and os.path.getsize(path) > 0:
        stats["skip"] += 1
        return
    async with sem:
        for attempt in range(5):
            try:
                tmp = path + ".part"
                await edge_tts.Communicate(item["text"], voice, rate=rate).save(tmp)
                if os.path.getsize(tmp) == 0:
                    raise RuntimeError("빈 파일")
                os.replace(tmp, path)
                stats["ok"] += 1
                done = stats["ok"] + stats["skip"]
                if stats["ok"] % 50 == 0:
                    print(f"  {done}/{stats['total']} 완료", flush=True)
                return
            except Exception as e:  # 네트워크 오류 등은 잠시 뒤 재시도
                await asyncio.sleep(2 * (attempt + 1))
                last = e
        stats["fail"] += 1
        print(f"  실패: {item['text'][:40]}… ({last})", file=sys.stderr, flush=True)


def write_manifest(items, voice):
    have = [i["key"] for i in items if os.path.exists(os.path.join(OUT, i["key"] + ".mp3"))]
    with open(os.path.join(OUT, "manifest.js"), "w", encoding="utf-8") as f:
        f.write("// 미리 녹음된 음성 목록 (tools/build_audio.py 가 생성)\n")
        f.write("window.AUDIO_CLIPS = " + json.dumps({"voice": voice, "keys": " ".join(sorted(have))}) + ";\n")
    return len(have)


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--voice", default="ko-KR-SunHiNeural")
    ap.add_argument("--rate", default="+0%")
    ap.add_argument("--jobs", type=int, default=6)
    ap.add_argument("--limit", type=int, default=0, help="시험용: 앞의 N개만")
    a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(ROOT, "tools", "texts.json"), encoding="utf-8") as f:
        items = json.load(f)
    todo = items[: a.limit] if a.limit else items
    stats = {"ok": 0, "skip": 0, "fail": 0, "total": len(todo)}
    print(f"문장 {len(todo)}개 녹음 시작 ({a.voice})", flush=True)
    sem = asyncio.Semaphore(a.jobs)
    await asyncio.gather(*(make(sem, i, a.voice, a.rate, stats) for i in todo))
    n = write_manifest(items, a.voice)
    print(f"새로 만듦 {stats['ok']}, 이미 있음 {stats['skip']}, 실패 {stats['fail']} / manifest {n}개", flush=True)
    # 더 이상 쓰지 않는 파일 정리
    keep = {i["key"] + ".mp3" for i in items}
    for fn in os.listdir(OUT):
        if fn.endswith(".mp3") and fn not in keep:
            os.remove(os.path.join(OUT, fn))


if __name__ == "__main__":
    asyncio.run(main())
