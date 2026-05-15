"""
Har bir kamera indeksini MSMF va DSHOW backendlar bilan sinab ko'radi.
USB hub qayta ulanganidan keyin ishlatiladi.
"""
import cv2
import time

BACKENDS = [
    ("MSMF",  cv2.CAP_MSMF),
    ("DSHOW", cv2.CAP_DSHOW),
    ("ANY",   cv2.CAP_ANY),
]

def identify():
    print("=" * 60)
    print("  KAMERA TEST - barcha backendlar bilan")
    print("=" * 60)

    results = {}

    for backend_name, backend_id in BACKENDS:
        print(f"\n  --- {backend_name} backend ---")
        for i in range(5):
            cap = cv2.VideoCapture(i, backend_id)
            if not cap.isOpened():
                print(f"    [{i}] ochilmadi")
                cap.release()
                continue

            time.sleep(0.3)
            ok, frame = cap.read()
            w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
            h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

            if ok and frame is not None:
                key = (i, backend_name)
                if key not in results:
                    # Raqam yozib rasm saqlash
                    cv2.putText(frame, f"IDX={i} {backend_name}", (20, h // 2),
                                cv2.FONT_HERSHEY_SIMPLEX, 2.0, (0, 255, 0), 4)
                    filename = f"cam_{i}_{backend_name}.jpg"
                    cv2.imwrite(filename, frame)
                    results[key] = filename
                    print(f"    [{i}] FRAME OK {w}x{h} -> {filename}")
            else:
                print(f"    [{i}] ochildi lekin frame yo'q ({w}x{h})")

            cap.release()
            time.sleep(0.2)

    print("\n" + "=" * 60)
    print(f"  Jami {len(results)} ta ishlaydigan kamera topildi")
    for (idx, be), fname in sorted(results.items()):
        print(f"    index={idx}  backend={be}  -> {fname}")
    print("=" * 60)

if __name__ == "__main__":
    identify()
