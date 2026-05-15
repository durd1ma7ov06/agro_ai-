import cv2

def check_cameras():
    print("Kameralarni chuqurroq qidiryapman (DirectShow orqali)...")
    found = []
    # Windows'da CAP_DSHOW ko'pincha yaxshiroq ishlaydi
    for i in range(10):
        cap = cv2.VideoCapture(i, cv2.CAP_DSHOW)
        if cap.isOpened():
            ret, frame = cap.read()
            if ret:
                print(f"Kamera topildi! Index: {i}")
                found.append(i)
            cap.release()
    
    if not found:
        print("Hech qanday kamera topilmadi. USB ulanishini tekshiring.")
    else:
        print(f"Jami topilgan kameralar soni: {len(found)}")
    return found

if __name__ == "__main__":
    check_cameras()
