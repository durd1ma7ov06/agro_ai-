import cv2

def check_cameras():
    print("Kameralarni qidiryapman...")
    found = []
    for i in range(10):
        cap = cv2.VideoCapture(i)
        if cap.isOpened():
            ret, frame = cap.read()
            if ret:
                print(f"Kamera topildi! Index: {i}")
                found.append(i)
            cap.release()
    
    if not found:
        print("Hech qanday kamera topilmadi. USB ulanishini tekshiring.")
    return found

if __name__ == "__main__":
    check_cameras()
