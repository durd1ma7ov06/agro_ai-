"""Kamera diagnostika 4 - kameralar orasidagi delay bilan."""
from __future__ import annotations

import time
import cv2


def open_capture(index, width, height, fps, fourcc):
    cap = cv2.VideoCapture(index, cv2.CAP_DSHOW)
    cap.set(cv2.CAP_PROP_FOURCC, cv2.VideoWriter_fourcc(*fourcc))
    cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
    cap.set(cv2.CAP_PROP_FRAME_WIDTH, width)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, height)
    cap.set(cv2.CAP_PROP_FPS, fps)
    return cap


def grab_frame(cap, settle=8):
    last = None
    for _ in range(settle):
        ok, frame = cap.read()
        if ok:
            last = frame
        time.sleep(0.05)
    return last


def test_with_delay(width, height, fps, delay_sec):
    print(f"\n  {width}x{height}@{fps}fps, delay={delay_sec}s orasida")
    caps = []
    for idx in [0, 1, 2]:
        cap = open_capture(idx, width, height, fps, "MJPG")
        if not cap.isOpened():
            print(f"    [{idx}] ochilmadi")
            for c in caps:
                c.release()
            cap.release()
            return False
        caps.append(cap)
        time.sleep(delay_sec)
        print(f"    [{idx}] ochildi")

    working = 0
    for idx, cap in enumerate(caps):
        frame = grab_frame(cap, 10)
        if frame is not None:
            working += 1
    
    for cap in caps:
        cap.release()
    
    print(f"    Natija: {working}/3")
    return working == 3


def main():
    print("=" * 60)
    print("DELAY BILAN KAMERA TEST")
    print("=" * 60)

    # 480x360 ni turli delaylar bilan sinash
    for delay in [1.0, 2.0, 3.0]:
        if test_with_delay(480, 360, 10, delay):
            print(f"\n>>> 480x360 ishladi delay={delay}s bilan!")
            return
        time.sleep(2)

    # 424x240 turli FPS bilan
    for fps in [15, 20, 30]:
        if test_with_delay(424, 240, fps, 1.0):
            print(f"\n>>> 424x240@{fps}fps ishladi!")
            return
        time.sleep(2)

    print("\nFaqat eng past konfig ishlayapti.")


if __name__ == "__main__":
    main()
