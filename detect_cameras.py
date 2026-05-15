"""
USB Hub orqali ulangan barcha kameralarni aniqlash.
DSHOW + MSMF + DEFAULT backendlarni sinab ko'radi.
"""
import cv2

BACKENDS = [
    ("MSMF",    cv2.CAP_MSMF),
    ("DSHOW",   cv2.CAP_DSHOW),
    ("DEFAULT", cv2.CAP_ANY),
]

def try_open(index, backend_id):
    cap = cv2.VideoCapture(index, backend_id)
    if not cap.isOpened():
        cap.release()
        return None
    ret, _ = cap.read()
    w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    cap.release()
    return {"index": index, "frame": ret, "w": w, "h": h}

def scan_cameras(max_index=10):
    print("=" * 60)
    print("  KAMERA SKANERI  (MSMF + DSHOW + DEFAULT)")
    print("=" * 60)

    best = {}   # index -> best result

    for backend_name, backend_id in BACKENDS:
        for i in range(max_index):
            r = try_open(i, backend_id)
            if r is None:
                continue
            # Agar allaqachon frame olingan bo'lsa, o'zgartirmaymiz
            prev = best.get(i)
            if prev is None or (r["frame"] and not prev["frame"]):
                best[i] = {**r, "backend": backend_name}

    print()
    working = sorted([v for v in best.values() if v["frame"]], key=lambda x: x["index"])
    opened  = sorted([v for v in best.values() if not v["frame"]], key=lambda x: x["index"])

    for v in working:
        print(f"  [{v['index']}] FRAME OK  {v['w']}x{v['h']}  backend={v['backend']}")
    for v in opened:
        print(f"  [{v['index']}] OPENED, no frame  {v['w']}x{v['h']}  backend={v['backend']}")
    for i in range(max_index):
        if i not in best:
            print(f"  [{i}] -")

    print()
    print(f"  Ishlaydigan kameralar: {[v['index'] for v in working]}")
    print()

    if len(working) >= 1:
        print("  config.json uchun tavsiya:")
        names = ["front", "left", "right"]
        ext = [v for v in working if v["index"] != 0]   # 0 = ichki
        for idx, cam in enumerate(ext[:3]):
            name = names[idx]
            print(f'    "{name}" -> source: "external:{cam["index"]}"  (backend={cam["backend"]})')
    print("=" * 60)
    return working

if __name__ == "__main__":
    scan_cameras()
