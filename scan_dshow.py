import cv2
def scan_dshow(max_idx=10):
    print("DSHOW SCAN")
    for i in range(max_idx):
        cap = cv2.VideoCapture(i, cv2.CAP_DSHOW)
        if cap.isOpened():
            ret, _ = cap.read()
            print(f"Index {i}: OPENED, Frame: {ret}")
            cap.release()
        else:
            print(f"Index {i}: CLOSED")

if __name__ == "__main__":
    scan_dshow()
