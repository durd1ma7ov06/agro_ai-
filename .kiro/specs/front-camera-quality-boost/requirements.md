# Requirements Document

## Introduction

Hozirgi `Agro_AI` tizimida `front` (old) kamera asosiy ko'rish manbai bo'lib, `flower_robot/vision.py` ichidagi `CameraWorker` orqali ochiladi va `YOLOWorld` modeli (`yolov8s-world.pt`) bilan o'simlik (gul/begona o't) aniqlash uchun ishlatiladi. Foydalanuvchi old kameradan kelayotgan tasvir sifati past bo'lganligi sababli o'simlik tanish (plant detection) ishonchsiz ekanini bildirgan.

Ushbu funksiya old kameraning sifatini quyidagi yo'nalishlarda yaxshilashga qaratilgan:

1. **Capture parametrlari** — har bir kamera uchun alohida `resolution`, `fps`, `fourcc` va backend (DSHOW/MSMF) sozlamalari.
2. **Sensor sozlamalari** — `exposure`, `gain`, `white_balance`, `focus`, `brightness`, `contrast`, `saturation`, `sharpness` qiymatlarini config orqali boshqarish.
3. **Image enhancement (oldindan ishlov berish)** — denoise, sharpen, CLAHE (kontrast tenglashtirish), gamma to'g'rilash, ROI kesish (crop).
4. **Stream va detection ajratilishi** — telefon ekraniga ko'rsatiladigan stream bilan YOLO ga beriladigan tasvir sifati alohida boshqariladi (telefon uchun kichik/siqilgan, YOLO uchun yuqori sifatli).
5. **Konfiguratsiya** — barcha sozlamalar `config.json` ichida `cameras[].quality` va `cameras[].enhance` bloklari orqali tahrirlanadi va `config.example.json` da hujjatlanadi.

Bu funksiya yangi modul (`flower_robot/camera_quality.py`) qo'shadi va `CameraWorker` ni shu modulga ulaydi. Aniqlash modeli (`DetectionEngine.annotate`) chaqirilishidan oldin enhance qadamlari qo'llanadi.

## Glossary

- **Front_Kamera**: `config.json` ichidagi `cameras` ro'yxatida `name == "front"` bo'lgan kamera obyekti. `detect_flowers: true` bayrog'i bilan o'simlik aniqlash uchun ishlatiladi.
- **Capture_Pipeline**: `flower_robot/vision.py` ichidagi `CameraWorker._open_capture` va `_run` metodlari bajaradigan oqim — kamerani ochish, frame o'qish, transformatsiya qilish va JPEG ga kodlash.
- **Quality_Profile**: Bitta kamera uchun quyidagi maydonlardan iborat sozlamalar to'plami: `width`, `height`, `fps`, `fourcc`, `exposure`, `gain`, `white_balance`, `focus`, `brightness`, `contrast`, `saturation`, `sharpness`, `auto_exposure`, `auto_focus`, `auto_white_balance`.
- **Enhance_Profile**: Frame ustida YOLO ga uzatishdan oldin bajariladigan post-processing qadamlari: `denoise` (None|gaussian|bilateral|fastNlMeans), `sharpen` (None|unsharp_mask), `clahe` (yoqilgan/yoqilmagan + clip_limit + tile_grid_size), `gamma` (float), `roi_crop` ({x, y, w, h} yoki null).
- **Stream_Frame**: Telefon brauzeriga MJPEG sifatida yuboriladigan, `vision.stream_width × vision.stream_height` o'lchamiga keltirilgan va `vision.jpeg_quality` bilan kodlangan kadr.
- **Detection_Frame**: `DetectionEngine.annotate` ga uzatiladigan, enhance qadamlari qo'llangan `numpy` massivi.
- **Quality_Manager**: Yangi `flower_robot/camera_quality.py` moduli ichidagi `apply_quality_profile(capture, profile)` va `enhance_frame(frame, enhance_profile)` funksiyalarini ta'minlovchi komponent.
- **Doctor_Tekshiruvi**: `python main.py doctor` buyrug'i bajaradigan diagnostika; `flower_robot/doctor.py` ichida amalga oshirilgan.
- **Quality_Snapshot**: `front_camera_quality.jpg` nomli, oxirgi enhance qilingan front kamera kadrining diskka saqlangan diagnostika fayli.

## Requirements

### Requirement 1: Per-Camera Quality Profile konfiguratsiyasi

**User Story:** Robot operatori sifatida, men `config.json` orqali har bir kameraga (ayniqsa `front` ga) alohida sifat sozlamalarini bera olishni xohlayman, shunda old kamerani qolgan ikki kameradan qattiqroq sozlay olaman.

#### Acceptance Criteria

1. WHEN `config.json` yuklanadi, THE Capture_Pipeline SHALL har bir `cameras[i]` obyektidagi `quality` blokini `Quality_Profile` sifatida o'qiydi va shu kameraga qo'llaydi.
2. WHERE biron-bir `Quality_Profile` maydoni belgilanmagan, THE Capture_Pipeline SHALL hozirgi `vision` blokidagi global qiymatdan (`stream_width`, `stream_height`, `capture_fps`, `capture_fourcc`) foydalanadi.
3. WHEN Front_Kamera `Quality_Profile.width` va `Quality_Profile.height` qiymatlari belgilangan, THE Capture_Pipeline SHALL `cv2.CAP_PROP_FRAME_WIDTH` va `cv2.CAP_PROP_FRAME_HEIGHT` ni shu qiymatlarga o'rnatadi.
4. WHEN Front_Kamera `Quality_Profile.fourcc` qiymati 4 ta belgidan iborat satr bo'ladi, THE Capture_Pipeline SHALL `cv2.CAP_PROP_FOURCC` ni shu kodga o'rnatadi.
5. IF `Quality_Profile.width` yoki `Quality_Profile.height` qiymati 0 dan kichik yoki 7680 dan katta bo'ladi, THEN THE Capture_Pipeline SHALL ushbu qiymatni rad etadi va xatoni `flower_robot/state.py` orqali `error` maydoniga yozadi.
6. WHERE `Quality_Profile.fps` qiymati 1 dan 60 gacha oraliqda berilgan, THE Capture_Pipeline SHALL `cv2.CAP_PROP_FPS` ni shu qiymatga sozlaydi.

### Requirement 2: Sensor parametrlarini boshqarish

**User Story:** Robot operatori sifatida, men o'simlik tanishni yaxshilash uchun old kameraning ekspozitsiyasi, oq balansi va fokusini config orqali aniq qiymatlarga qo'ya olishni xohlayman.

#### Acceptance Criteria

1. WHEN Front_Kamera ochiladi va `Quality_Profile.auto_exposure` qiymati `false` bo'ladi, THE Capture_Pipeline SHALL `cv2.CAP_PROP_AUTO_EXPOSURE` ni manual rejimga o'rnatadi va `cv2.CAP_PROP_EXPOSURE` ga `Quality_Profile.exposure` qiymatini yuboradi.
2. WHEN Front_Kamera ochiladi va `Quality_Profile.auto_white_balance` qiymati `false` bo'ladi, THE Capture_Pipeline SHALL `cv2.CAP_PROP_AUTO_WB` ni 0 ga o'rnatadi va `cv2.CAP_PROP_WB_TEMPERATURE` ga `Quality_Profile.white_balance` qiymatini yuboradi.
3. WHEN Front_Kamera ochiladi va `Quality_Profile.auto_focus` qiymati `false` bo'ladi, THE Capture_Pipeline SHALL `cv2.CAP_PROP_AUTOFOCUS` ni 0 ga o'rnatadi va `cv2.CAP_PROP_FOCUS` ga `Quality_Profile.focus` qiymatini yuboradi.
4. WHERE `Quality_Profile.brightness`, `Quality_Profile.contrast`, `Quality_Profile.saturation` yoki `Quality_Profile.sharpness` qiymatlari berilgan, THE Capture_Pipeline SHALL har bir qiymatni mos `cv2.CAP_PROP_*` xususiyatiga uzatadi.
5. IF Quality_Manager biron-bir sensor xususiyatini o'rnata olmaydi, THEN THE Quality_Manager SHALL ushbu xususiyat nomini va xato matnini `WARNING` darajasida loglaydi va boshqa xususiyatlarni o'rnatishni davom ettiradi.
6. WHEN Quality_Manager Quality_Profile ni qo'llab bo'ladi, THE Quality_Manager SHALL haqiqatda o'rnatilgan har bir xususiyatning kamera tomonidan qaytarilgan qiymatini `Doctor_Tekshiruvi` ga ko'rinadigan `applied_quality` lug'ati sifatida `RobotStateStore` ga yozadi.

### Requirement 3: Frame enhancement (oldindan ishlov berish)

**User Story:** Robot operatori sifatida, men YOLO ga yuborilgan kadrlarda shovqin kamayishi, kontrast yaxshilanishi va o'simlik chetlari aniqroq ko'rinishini xohlayman, shunda detection ishonchi oshadi.

#### Acceptance Criteria

1. WHEN Front_Kamera `Enhance_Profile.clahe.enabled` qiymati `true` bo'ladi, THE Quality_Manager SHALL frame ni LAB rang fazosiga o'tkazadi, L kanaliga `cv2.createCLAHE(clipLimit, tileGridSize)` ni qo'llaydi va BGR ga qaytaradi.
2. WHEN Front_Kamera `Enhance_Profile.denoise` qiymati `bilateral` bo'ladi, THE Quality_Manager SHALL frame ga `cv2.bilateralFilter` ni `d=9, sigmaColor=75, sigmaSpace=75` qiymatlari bilan qo'llaydi.
3. WHEN Front_Kamera `Enhance_Profile.sharpen` qiymati `unsharp_mask` bo'ladi, THE Quality_Manager SHALL frame ga unsharp mask filtri (`cv2.GaussianBlur` + `cv2.addWeighted` formulasi) ni qo'llaydi.
4. WHEN Front_Kamera `Enhance_Profile.gamma` qiymati 0.1 dan 3.0 gacha oraliqda bo'ladi, THE Quality_Manager SHALL frame ga `255 * (frame/255) ** (1/gamma)` formulasini lookup table orqali qo'llaydi.
5. WHEN Front_Kamera `Enhance_Profile.roi_crop` `null` dan farqli bo'ladi, THE Quality_Manager SHALL berilgan `{x, y, w, h}` to'rtburchakni kesib oladi va keyingi qadamlarni faqat shu kesilgan qismga qo'llaydi.
6. THE Quality_Manager SHALL Enhance_Profile qadamlarini quyidagi tartibda qo'llaydi: `roi_crop` → `denoise` → `clahe` → `gamma` → `sharpen`.
7. IF Enhance_Profile ning birorta qadami xato bersa, THEN THE Quality_Manager SHALL ushbu kadrni transformatsiyasiz qaytaradi va xato matnini `RobotStateStore` ning `error` maydoniga yozadi.
8. WHEN Front_Kamera uchun `detect_flowers` qiymati `true` bo'ladi, THE Capture_Pipeline SHALL Detection_Frame ni Quality_Manager.enhance_frame chaqiruvi natijasidan oladi.

### Requirement 4: Stream va detection sifatlarini ajratish

**User Story:** Robot operatori sifatida, men telefon brauzeriga ko'rsatiladigan stream tezligi sekinlashmasligi, lekin YOLO ga yuborilgan tasvir yuqori sifatli bo'lishini xohlayman.

#### Acceptance Criteria

1. WHEN Capture_Pipeline yangi kadr o'qiydi, THE Capture_Pipeline SHALL Detection_Frame ni `Quality_Profile.width × Quality_Profile.height` o'lchamida saqlaydi va Stream_Frame ni faqat MJPEG kodlash bosqichida `vision.stream_width × vision.stream_height` ga `cv2.resize` qiladi.
2. WHEN Stream_Frame kodlanadi, THE Capture_Pipeline SHALL `vision.jpeg_quality` qiymatini ishlatadi.
3. WHERE Front_Kamera uchun `quality.detection_jpeg_quality` belgilangan, THE Quality_Manager SHALL Detection_Frame ni saqlash kerak bo'lganda shu qiymatdan foydalanadi.
4. WHEN Detection_Frame `DetectionEngine.annotate` ga uzatiladi, THE Capture_Pipeline SHALL `vision.imgsz` qiymatini Detection_Frame ning eng katta o'lchamidan kichik qilib avtomatik kamaytirmaydi (ya'ni original sifatli kadr beriladi).

### Requirement 5: O'simlik tanish ishonchini kuzatish

**User Story:** Robot operatori sifatida, men sifat o'zgartirishlarini qilganimda o'simlik tanish ishonchi (confidence) qanchalik o'zgarishini ko'rishni xohlayman, shunda qaysi sozlama foyda berayotganini ajrata olaman.

#### Acceptance Criteria

1. WHEN DetectionEngine yangi natija qaytaradi, THE Capture_Pipeline SHALL natijaning `confidence` qiymatini `RobotStateStore.update_camera` orqali `last_confidence` maydoniga yozadi.
2. THE Capture_Pipeline SHALL har bir kamera uchun oxirgi 30 ta detection ning o'rtacha confidence qiymatini `avg_confidence_30` sifatida saqlaydi.
3. WHEN web dashboard kamera holatini so'raydi, THE Server SHALL `applied_quality`, `last_confidence` va `avg_confidence_30` qiymatlarini JSON javobida qaytaradi.
4. WHERE `Doctor_Tekshiruvi` ishga tushiriladi va `--skip-cameras` flagi berilmagan, THE Doctor_Tekshiruvi SHALL har bir yoqilgan kamera uchun haqiqiy `width × height`, `fps` va `applied_quality` qiymatlarini chiqaradi.

### Requirement 6: Diagnostika snapshotlari

**User Story:** Robot operatori sifatida, men sozlamalarni o'zgartirgandan keyin enhance qilingan kadr qanday ko'rinishini ko'rishni xohlayman, shunda kamera oldida turib natijani tekshira olaman.

#### Acceptance Criteria

1. WHEN foydalanuvchi `python main.py doctor --camera-snapshot` buyrug'ini ishga tushiradi, THE Doctor_Tekshiruvi SHALL har bir yoqilgan kamera uchun bitta enhance qilingan kadrni `<camera_name>_camera_quality.jpg` faylga saqlaydi.
2. WHEN Quality_Snapshot saqlanadi, THE Doctor_Tekshiruvi SHALL fayl yo'lini va o'rnatilgan `Quality_Profile` ni terminalga chiqaradi.
3. IF Quality_Snapshot yozish vaqtida disk yoziladigan emas, THEN THE Doctor_Tekshiruvi SHALL aniq xato matni bilan exit code 1 qaytaradi.
4. WHEN Quality_Snapshot yaratiladi, THE Doctor_Tekshiruvi SHALL kadr ustiga `Quality_Profile` ning asosiy qiymatlarini (`width × height @ fps`, `exposure`, `gamma`) overlay sifatida yozadi.

### Requirement 7: Konfiguratsiya namunasi va orqaga moslik

**User Story:** Yangi foydalanuvchi sifatida, men `config.example.json` ni ko'chirib qo'yganda old kamera uchun ishlaydigan default sifat profilini olishni xohlayman, va eski configim ham buzilmasligini istayman.

#### Acceptance Criteria

1. THE `config.example.json` SHALL `front` kamerasi ichida `quality` va `enhance` bloklari bilan to'liq ishchi profil ko'rsatadi va har bir maydon uchun izoh berishni `README.md` ga qo'shadi.
2. WHEN `config.json` faylida `cameras[i].quality` yoki `cameras[i].enhance` bloklari yo'q bo'ladi, THE Capture_Pipeline SHALL hozirgi xulqni saqlab qoladi (orqaga moslik) va xatosiz ishga tushadi.
3. WHEN `front_camera_quality_boost` funksiyasi birinchi marta ishga tushadi va `config.json` da `quality` bloki yo'q, THE Bootstrap SHALL eski `config.json` ni o'zgartirmaydi va konsolda foydalanuvchiga `config.example.json` dagi yangi maydonlar haqida bir martalik eslatma chiqaradi.
4. THE Capture_Pipeline SHALL noma'lum `quality` yoki `enhance` maydonlarini ogohlantirish bilan o'tkazib yuboradi va kamerani baribir ochadi.
