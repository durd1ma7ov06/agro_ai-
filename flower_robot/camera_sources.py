from __future__ import annotations

import glob
import os
import sys
from pathlib import Path

try:
    import cv2
except ImportError:  # pragma: no cover
    cv2 = None  # type: ignore[assignment]

INTERNAL_CAMERA_HINTS = (
    "acer",
    "built-in",
    "facetime",
    "integrated",
    "internal",
    "user facing",
)

# Windows: DSHOW backend eng ishonchli ishlaydi 3 ta USB kamera bilan.
# MSMF ba'zan indeks orqali ochishni qo'llab-quvvatlamaydi.
WINDOWS_PREFERRED_BACKEND = cv2.CAP_DSHOW if cv2 is not None else 0


def _video_name(path: str) -> str:
    device = Path(path).name
    name_path = Path("/sys/class/video4linux") / device / "name"
    try:
        return name_path.read_text(encoding="utf-8", errors="ignore").strip()
    except OSError:
        return ""


def _looks_internal_camera(path: str) -> bool:
    haystack = f"{path} {_video_name(path)}".lower()
    return any(hint in haystack for hint in INTERNAL_CAMERA_HINTS)


def _linux_external_camera_sources() -> list[str]:
    sources: list[str] = []
    seen: set[str] = set()

    for pattern in ("/dev/v4l/by-path/*video-index0", "/dev/video*"):
        for candidate in sorted(glob.glob(pattern)):
            resolved = os.path.realpath(candidate)
            if resolved in seen or _looks_internal_camera(resolved):
                continue
            seen.add(resolved)
            sources.append(candidate if pattern.startswith("/dev/v4l") else resolved)
    return sources


def _parse_external_index(source: str) -> int | None:
    if not source.startswith("external:"):
        return None
    try:
        index = int(source.split(":", 1)[1])
    except (IndexError, ValueError):
        return None
    return index if index >= 0 else None


def get_preferred_backend() -> int:
    """Windows uchun DSHOW, Linux uchun V4L2, boshqalar uchun default."""
    if cv2 is None:
        return 0
    if os.name == "nt":
        return WINDOWS_PREFERRED_BACKEND
    if sys.platform.startswith("linux"):
        return cv2.CAP_V4L2
    return cv2.CAP_ANY


def resolve_camera_source(source: int | str) -> int | str:
    """Resolve camera source.

    Manba quyidagilardan biri bo'lishi mumkin:
      - integer (masalan, 0, 1, 2) - to'g'ridan-to'g'ri OpenCV indeks
      - "external:N" - tashqi USB kamera N (Linuxda ichki kamera o'tkazib yuboriladi)
      - "demo:NAME" - demo kamera (test rejimi)
    """
    if not isinstance(source, str):
        return source

    external_index = _parse_external_index(source.strip().lower())
    if external_index is None:
        return source

    if sys.platform.startswith("linux"):
        candidates = _linux_external_camera_sources()
        if external_index < len(candidates):
            return candidates[external_index]
        return source

    # Windows: external:N to'g'ridan-to'g'ri indeks N ga aylanadi.
    # Foydalanuvchi config.json da 0/1/2/3 indekslarini bilib qo'yishi kerak.
    # Laptop kamerasini chetlab o'tish uchun aniq indeksni ko'rsating.
    if os.name == "nt" or sys.platform.startswith("win"):
        return external_index

    return external_index
