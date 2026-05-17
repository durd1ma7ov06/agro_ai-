"""Kamera diagnostika 2 - turli backendlar va past rezolyutsiyalarda sinash."""
from __future__ import annotations

import time
from pathlib import Path

import cv2
import numpy as np


def open_capture(index: int, backend: int, width: int = 320, height: int = 240, fps: int = 10, fourcc: str = "MJPG") -> cv2.VideoCapture:
    cap = cv2.VideoCapture(index, backend)
    if fourcc:
        cap.set(cv2.CAP_PROP_FOURCC, cv2.VideoWriter_fourcc(*fourcc))
    cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
    cap.set(cv2.CAP_PROP_FRAME_WIDTH, width)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, height)
    if fps > 0:
        cap.set(cv2.CAP_PROP_FPS, fps)
    return cap


def grab_frame(cap, settle: int = 5):
    last = None
    for _ in range(settle):
        ok, frame = cap.read()
        if ok:
            last = frame
        time.sleep(0.05)
    return last


def test_combo(indices: list[int], backend_name: str, backend: int, width: int, height: int, fourcc: str) -> tuple[bool, list[int]]:
    print(f"\n  Sinov: indices={indices}, backend={backend_name}, {width}x{height}, fourcc={fourcc}")
    caps = {}
    for idx in indices:
        cap = open_capture(idx, backend, width, height, 10, fourcc)
        if cap.isOpened():
            caps[idx] = cap
            print(f"    [{idx}] ochildi")
            time.sleep(0.4)
        else:
            print(f"    [{idx}] OCHILMADI")
            cap.release()

    working = []
    for idx, cap in caps.items():
        frame = grab_frame(cap, 5)
        if frame is not None:
            working.append(idx)
        else:
            print(f"    [{idx}] frame OLINMADI")

    for cap in caps.values():
        cap.release()

    success = len(working) == len(indices)
    print(f"    Natija: {len(working)}/{len(indices)} -> {'✓' if success else '✗'}  ishlaganlar={working}")
    return success, working


def main():
    print("=" * 60)
    print("KAMERA KOMBINATSIYALARINI SINASH")
    print("=" * 60)

    indices_to_try = [0, 1, 2]  # 3 ta web kamera

    configs = [
        ("DSHOW", cv2.CAP_DSHOW, 320, 240, "MJPG"),
        ("DSHOW", cv2.CAP_DSHOW, 320, 240, "YUY2"),
        ("DSHOW", cv2.CAP_DSHOW, 160, 120, "MJPG"),
        ("MSMF", cv2.CAP_MSMF, 320, 240, "MJPG"),
        ("MSMF", cv2.CAP_MSMF, 320, 240, "YUY2"),
        ("MSMF", cv2.CAP_MSMF, 160, 120, "MJPG"),
        ("ANY", cv2.CAP_ANY, 320, 240, "MJPG"),
        ("ANY", cv2.CAP_ANY, 160, 120, "MJPG"),
    ]

    successful = []
    for name, backend, w, h, fourcc in configs:
        ok, working = test_combo(indices_to_try, name, backend, w, h, fourcc)
        if ok:
            successful.append((name, w, h, fourcc))
            print(f"\n  >>> MUVAFFAQIYAT: {name} {w}x{h} {fourcc} bilan 3 ta kamera birga ishladi! <<<")
            break
        time.sleep(1)

    print("\n" + "=" * 60)
    if successful:
        print("YECHIM TOPILDI:")
        for s in successful:
            print(f"  Backend: {s[0]}, Rezolyutsiya: {s[1]}x{s[2]}, FOURCC: {s[3]}")
    else:
        print("3 ta kamerani BIRGA ishlatib bo'lmadi.")
        print("Sabab: USB bandwidth yetishmaydi yoki driver konflikti.")
        print("Yechim variantlari:")
        print("  1. Web kameralarni alohida USB hublariga ulang")
        print("  2. USB 3.0 hub ishlating")
        print("  3. Rezolyutsiya/FPS ni yanada pasaytiring")
    print("=" * 60)


if __name__ == "__main__":
    main()
