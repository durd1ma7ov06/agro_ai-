"""Kamera diagnostika scripti.

Ushbu skript:
1. Har bir kamerani alohida ochadi va rasmni saqlaydi
2. So'ng bir vaqtning o'zida hamma kamerani ochib, qaysi indekslar bir vaqtda ishlay olishini tekshiradi
3. Qaysi kamera laptop ekanini taxminiy aniqlaydi (rasm hajmi va xususiyatlari bo'yicha)
"""
from __future__ import annotations

import time
from pathlib import Path

import cv2
import numpy as np

OUTPUT_DIR = Path(__file__).parent
MAX_INDEX = 6


def open_capture(index: int, backend: int) -> cv2.VideoCapture:
    cap = cv2.VideoCapture(index, backend)
    cap.set(cv2.CAP_PROP_FOURCC, cv2.VideoWriter_fourcc(*"MJPG"))
    cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
    return cap


def grab_frame(cap: cv2.VideoCapture, settle_frames: int = 5):
    last_frame = None
    for _ in range(settle_frames):
        ok, frame = cap.read()
        if ok:
            last_frame = frame
        time.sleep(0.1)
    return last_frame


def analyze_frame(frame) -> dict:
    """Rasm xususiyatlarini tahlil qiladi."""
    if frame is None:
        return {"valid": False}
    height, width = frame.shape[:2]
    mean_brightness = float(np.mean(frame))
    std_brightness = float(np.std(frame))
    return {
        "valid": True,
        "size": f"{width}x{height}",
        "brightness": round(mean_brightness, 1),
        "variance": round(std_brightness, 1),
    }


def step1_individual_test() -> dict:
    print("\n" + "=" * 60)
    print("BOSQICH 1: Har bir kamerani alohida tekshirish")
    print("=" * 60)
    results = {}
    for idx in range(MAX_INDEX):
        cap = open_capture(idx, cv2.CAP_DSHOW)
        if not cap.isOpened():
            print(f"  [{idx}] DSHOW ochilmadi")
            cap.release()
            continue
        frame = grab_frame(cap)
        info = analyze_frame(frame)
        if info["valid"]:
            out_path = OUTPUT_DIR / f"camera_{idx}.jpg"
            cv2.imwrite(str(out_path), frame)
            print(
                f"  [{idx}] OK -> {out_path.name} | "
                f"size={info['size']}, brightness={info['brightness']}, "
                f"variance={info['variance']}"
            )
            results[idx] = info
        else:
            print(f"  [{idx}] frame olinmadi")
        cap.release()
        time.sleep(0.5)
    return results


def step2_simultaneous_test(working_indices: list[int]) -> list[int]:
    print("\n" + "=" * 60)
    print(f"BOSQICH 2: {len(working_indices)} ta kamerani BIR VAQTDA ochish")
    print("=" * 60)
    captures = {}
    for idx in working_indices:
        cap = open_capture(idx, cv2.CAP_DSHOW)
        if cap.isOpened():
            captures[idx] = cap
            print(f"  [{idx}] ochildi")
            time.sleep(0.3)
        else:
            print(f"  [{idx}] ochilmadi")
            cap.release()

    print("\n  Frame olishni tekshirish (har biridan 5 frame)...")
    working = []
    for idx, cap in captures.items():
        frame = grab_frame(cap, settle_frames=5)
        if frame is not None:
            print(f"  [{idx}] frame OK")
            working.append(idx)
        else:
            print(f"  [{idx}] FRAME OLINMADI (band yoki bandwidth yetmaydi)")

    for cap in captures.values():
        cap.release()
    return working


def step3_pairwise_test(working_indices: list[int]) -> None:
    print("\n" + "=" * 60)
    print("BOSQICH 3: Juftlikda tekshirish (qaysi kamera juftlari mos keladi)")
    print("=" * 60)
    indices = sorted(working_indices)
    for i, a in enumerate(indices):
        for b in indices[i + 1:]:
            cap_a = open_capture(a, cv2.CAP_DSHOW)
            cap_b = open_capture(b, cv2.CAP_DSHOW)
            ok_a = cap_a.isOpened() and grab_frame(cap_a, 3) is not None
            ok_b = cap_b.isOpened() and grab_frame(cap_b, 3) is not None
            cap_a.release()
            cap_b.release()
            status = "✓ BIRGA ISHLAYDI" if (ok_a and ok_b) else "✗ KONFLIKT"
            print(f"  [{a}+{b}]: {status}  (a={ok_a}, b={ok_b})")
            time.sleep(0.5)


def main() -> None:
    print("KAMERA DIAGNOSTIKA - to'liq tahlil")

    individual = step1_individual_test()
    if not individual:
        print("\n[XATO] Hech qaysi kamera ishlamadi.")
        return

    working_indices = sorted(individual.keys())
    triple_ok = step2_simultaneous_test(working_indices)

    if len(triple_ok) >= 3:
        print(f"\n  [✓] {len(triple_ok)} ta kamera bir vaqtda ishladi: {triple_ok}")
    else:
        print(f"\n  [!] Faqat {len(triple_ok)} ta kamera bir vaqtda ishladi: {triple_ok}")
        print("       USB bandwidth muammosi bo'lishi mumkin.")
        step3_pairwise_test(working_indices)

    print("\n" + "=" * 60)
    print("XULOSA")
    print("=" * 60)
    print(f"  Topilgan kameralar: {working_indices}")
    print(f"  Bir vaqtda ishlaganlar: {triple_ok}")
    print("\n  Saqlangan rasmlar:")
    for idx in working_indices:
        print(f"    camera_{idx}.jpg")
    print("\n  Iltimos, rasmlarga qarang va laptop kamerasini aniqlang.")


if __name__ == "__main__":
    main()
