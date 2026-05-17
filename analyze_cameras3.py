"""Kamera diagnostika 3 - turli rezolyutsiyalarni navbat bilan sinash."""
from __future__ import annotations

import time
import cv2


def open_capture(index: int, width: int, height: int, fps: int = 10, fourcc: str = "MJPG") -> cv2.VideoCapture:
    cap = cv2.VideoCapture(index, cv2.CAP_DSHOW)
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


def test_three(width: int, height: int, fps: int, fourcc: str) -> bool:
    print(f"\n  Sinov: 3 kamera {width}x{height}@{fps}fps fourcc={fourcc}")
    caps = []
    for idx in [0, 1, 2]:
        cap = open_capture(idx, width, height, fps, fourcc)
        if not cap.isOpened():
            print(f"    [{idx}] ochilmadi")
            for c in caps:
                c.release()
            cap.release()
            return False
        caps.append(cap)
        time.sleep(0.5)
        print(f"    [{idx}] ochildi")

    working = 0
    for idx, cap in enumerate(caps):
        frame = grab_frame(cap, 8)
        if frame is not None:
            working += 1
        else:
            print(f"    [{idx}] FRAME OLINMADI")
    
    for cap in caps:
        cap.release()
    
    if working == 3:
        print(f"    ✓ HAMMASI ISHLADI!")
        return True
    print(f"    ✗ Faqat {working}/3 ishladi")
    return False


def main():
    print("=" * 60)
    print("KAMERA REZOLYUTSIYA TESTI (DSHOW backend)")
    print("=" * 60)
    
    # Eng yuqoridan boshlab pastga
    test_configs = [
        (640, 480, 10, "MJPG"),
        (480, 360, 10, "MJPG"),
        (424, 240, 10, "MJPG"),
        (320, 240, 10, "MJPG"),
        (320, 240, 5, "MJPG"),
        (240, 180, 10, "MJPG"),
        (240, 180, 5, "MJPG"),
        (176, 144, 10, "MJPG"),
        (160, 120, 10, "MJPG"),
    ]
    
    best = None
    for w, h, fps, fourcc in test_configs:
        if test_three(w, h, fps, fourcc):
            best = (w, h, fps, fourcc)
            break
        time.sleep(1.5)
    
    print("\n" + "=" * 60)
    if best:
        print(f"ENG YAXSHI ISHLAYDIGAN KONFIG:")
        print(f"  Rezolyutsiya: {best[0]}x{best[1]}")
        print(f"  FPS: {best[2]}")
        print(f"  FOURCC: {best[3]}")
    else:
        print("Hech qaysi konfig 3 kamera bilan ishlamadi.")
    print("=" * 60)


if __name__ == "__main__":
    main()
