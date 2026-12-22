# SPEC — Dad, How Does It Work? / พ่อ อันนี้ทำงานยังไง?

สเปกระดับเว็บ ใช้กับทุกกลไก ส่วนรายละเอียดของแต่ละกลไกอยู่ที่ `docs/mechanisms/<id>.md`

---

## 1. เป้าหมาย

- เว็บที่ทำให้คนทั่วไป "เห็น" ว่าข้างในของที่ใช้ทุกวันทำงานยังไง ผ่านโมเดล 3D ที่ขยับได้จริงและถูกต้องตามหลักกลไก
- เล่าเรื่องด้วยเสียงพ่ออธิบายให้ลูกฟัง เป็นภาษาพูด อบอุ่น มีเปรียบเทียบกับของใกล้ตัว
- มีสองโหมดในทุกหน้ากลไก คือ **ทัวร์** (พาดูทีละขั้น) และ **เล่นอิสระ** (ลองเองได้ทุกปุ่ม) และมีสวิตช์ **โหมดละเอียด** สำหรับคนที่อยากเห็นตัวเลขและศัพท์เทคนิค
- เพิ่มกลไกใหม่ได้ด้วยการเพิ่มโฟลเดอร์เดียวกับหนึ่งบรรทัดใน registry

ไม่อยู่ในขอบเขต (เวอร์ชันแรก): บัญชีผู้ใช้, ความคิดเห็น, backend, เสียงพากย์, VR/AR

## 2. แบรนด์และน้ำเสียง

- **ชื่อ:** `Dad, How Does It Work?` / `พ่อ อันนี้ทำงานยังไง?` (ภาษาไทยใช้ "พ่อ" เฉย ๆ ไม่มีครับ/ค่ะ ให้ลูกเป็นได้ทุกเพศ)
- ชื่อเว็บ, คำโปรย และโดเมนเก็บใน `src/app/site.config.ts` ที่เดียว
- **โลโก้:** SVG ที่เขียนเอง เป็นเฟืองสีส้มมีเครื่องหมาย "?" ตรงกลาง (ดูใน `docs/reference/gearbox-prototype.html`) ให้มีทั้งแบบเต็มและแบบไอคอน 32px สำหรับ favicon
- **ฟอนต์:** หัวข้อและตัวเลขใหญ่ใช้ `Mitr` 500/600 เนื้อหาใช้ `IBM Plex Sans Thai` 400/500/600 (โหลดจาก Google Fonts ด้วย `display=swap`) และอนุญาตให้ใช้ฟอนต์ได้เฉพาะสองตัวนี้
- **กฎน้ำเสียงของพ่อ (ข้อความโหมดทัวร์):**
  - ประโยคสั้น ไม่เกิน 2 ประโยคต่อบับเบิล ภาษาไทยยาวไม่เกินราว 140 ตัวอักษร
  - เริ่มจากสิ่งที่เห็นบนจอ แล้วค่อยอธิบายว่าทำไม
  - เปรียบเทียบกับของใกล้ตัว 1 ครั้งต่อ step เป็นอย่างมาก (จักรยาน, ไขควง, ประตู ฯลฯ)
  - ไม่ใช้ศัพท์เทคนิคโดยไม่อธิบาย ถ้าต้องใช้ ให้วงเล็บคำง่ายต่อท้ายในครั้งแรก
  - ฟองคำถามของลูกเป็นคำถามสั้นที่เด็กอยากรู้จริง ๆ (เช่น "แล้วทำไมต้องเหยียบคลัตช์ล่ะ?")
  - ภาษาอังกฤษใช้น้ำเสียงเดียวกัน เขียนใหม่ให้เป็นธรรมชาติในภาษาอังกฤษ ไม่แปลตรงตัว
- **โหมดละเอียด:** ใช้ภาษาเทคนิคตรง ๆ กระชับ มีตัวเลข หน่วย และชื่อชิ้นส่วนภาษาอังกฤษกำกับ

## 3. โครงสร้างเว็บและ routes

```
/                       → redirect ไป /th (หรือ /en ถ้า navigator.language ไม่ใช่ th*) และจำค่าที่เลือกไว้ใน localStorage
/:lang                  → หน้าแรก (รายการหมวด)
/:lang/:category        → หน้าหมวด (การ์ดกลไก)
/:lang/:category/:id    → หน้ากลไก
/:lang/:category/:id#tour        → เปิดในโหมดทัวร์
/:lang/:category/:id#tour-3      → เปิดทัวร์ที่ step 3 (เอาไว้แชร์)
```

- `lang` ∈ `th | en` ถ้าไม่ตรงให้ไปหน้า 404 ของภาษานั้น
- สลับภาษาแล้วอยู่หน้าเดิม และคงสถานะของฉากไว้ (เกียร์ที่เข้าอยู่, step ของทัวร์)
- Cloudflare Pages: ห้ามมี `404.html` ที่ root เพื่อให้ Pages ทำ SPA fallback ไปที่ `index.html`

**หมวดและกลไก (ข้อมูลเริ่มต้นใน `mechanisms/registry.ts`):**

| หมวด                     | id                 | ชื่อไทย            | ชื่ออังกฤษ                | สถานะ |
| ------------------------ | ------------------ | ---------------- | ---------------------- | ----- |
| car (รถยนต์ / Cars)       | manual-gearbox     | เกียร์ธรรมดา 5 สปีด | 5-speed manual gearbox | ready |
| car                      | disc-brake         | เบรกแบบดิสก์       | Disc brake             | soon  |
| car                      | four-stroke-engine | เครื่องยนต์ 4 จังหวะ | Four-stroke engine     | soon  |
| home (ของใช้ในบ้าน / Home) | air-conditioner    | แอร์บ้าน           | Air conditioner        | soon  |
| home                     | electric-fan       | พัดลม             | Electric fan           | soon  |
| home                     | air-fryer          | หม้ออบลมร้อน       | Air fryer              | soon  |

## 4. หน้าเว็บ

### 4.1 หน้าแรก

- ส่วนบน: โลโก้, ชื่อเว็บ, ปุ่มสลับภาษา TH/EN
- Hero: ฉาก 3D ขนาดเล็กของกลไกที่ `ready` หมุนวนช้า ๆ (ใช้ instance เดียวกับหน้ากลไกแบบ `mode: 'showcase'` ไม่มี UI) พร้อมประโยค "เคยสงสัยไหมว่าข้างในมันทำงานยังไง?" และปุ่มไปหน้ากลไกล่าสุด
- รายการหมวด: การ์ดใหญ่ต่อหมวด แสดงจำนวนกลไกที่พร้อมแล้ว
- ถ้าเครื่องไม่รองรับ WebGL2 ให้ hero แสดงรูปปกนิ่งแทน

### 4.2 หน้าหมวด

- Grid การ์ดกลไก การ์ดหนึ่งใบมีรูปปก (`public/thumbs/<id>.webp`), ชื่อ, คำโปรย 1 บรรทัด และป้าย "เร็ว ๆ นี้" ถ้าสถานะเป็น `soon`
- การ์ดของกลไกที่ `soon` กดไม่ได้ และรูปปกเป็น SVG ลายเส้นที่สร้างจากโค้ด (โครงเฟืองหรือใบพัดแบบ generic) ไม่ใช่ render

### 4.3 หน้ากลไก (เน้น Desktop)

**Desktop ≥ 1100px** (ต้นแบบใช้ layout นี้):

```
┌ header: โลโก้ · breadcrumb · TH/EN · ปุ่ม [ทัวร์ | เล่นอิสระ] · สวิตช์ โหมดละเอียด · ปุ่มเสียง ┐
├──────────────────────── canvas ─────────────────────────┬──── panel 360px ─────┤
│ ป้ายสถานะ (มุมซ้ายบน)            มุมกล้อง (มุมขวาบน)    │ readouts             │
│                                                         │ controls ของกลไก     │
│ บับเบิลพ่อ / ลูก (มุมซ้ายล่าง)                          │ ตัวเลือกการแสดงผล    │
└─────────────────────────────────────────────────────────┴──────────────────────┘
```

- **Tablet 700–1099px:** panel ย้ายไปอยู่ใต้ canvas และ canvas สูง 60vh
- **มือถือ < 700px:** canvas เต็มจอ และ panel เป็น bottom sheet ลากได้ 3 ระดับ (ปิด/ครึ่ง/เต็ม) ลด DPR เหลือ 1.25 ปิด outline effect และใช้ edges เฉพาะตอนเลือก blueprint
- ในโหมดทัวร์ panel จะแสดง TourPlayer (ดู §8) แทน controls และ readouts ย่อลงเหลือบรรทัดเดียว

## 5. ระบบโมดูลกลไก (`src/mechanisms/types.ts`)

```ts
export type CategoryId = 'car' | 'home'
export type Lang = 'th' | 'en'

export interface MechanismModule {
  id: string
  category: CategoryId
  status: 'ready' | 'soon'
  order: number
  i18n: () => Promise<Record<Lang, Record<string, unknown>>> // merge เข้า namespace `mech.<id>`
  load?: () => Promise<{ create: (ctx: StageContext) => MechanismInstance }>
}

export interface StageContext {
  three: typeof import('three')
  stage: Stage // renderer, scene, camera, clock
  looks: LookSystem // material factory ที่รู้จักธีม
  kit: typeof import('@/kit') // gears, lathe, bearing …
  t: (key: string, params?: Record<string, unknown>) => string
  mode: 'full' | 'showcase' | 'thumbnail'
}

export interface MechanismInstance {
  root: THREE.Object3D
  parts: PartDef[] // ทุกชิ้นที่ hover/เลือก/ไฮไลต์ได้
  views: CameraView[] // มุมกล้องสำเร็จรูป, ตัวแรกคือมุมเริ่มต้น
  controls: ControlDef[] // แผงควบคุมของโหมดเล่นอิสระ
  readouts: ReadoutDef[] // ตัวเลขที่แสดง (บางตัวมี detailOnly: true)
  tour: TourStep[]
  shortcuts: ShortcutDef[]
  state: Record<string, unknown> // reactive, ใช้ทั้ง controls, readouts, tour
  update(dt: number): void // เรียกทุกเฟรม (dt เป็นวินาที ถูกคูณ timeScale แล้ว)
  powerFlow?(): Set<string> // part ids ที่กำลังส่งกำลังอยู่
  status?(): StatusChip[] // ป้ายสถานะมุมซ้ายบน
  dadLine?(): string | null // บรรทัดพ่อในโหมดเล่นอิสระ (i18n key) เปลี่ยนตามสถานะ
  dispose(): void
}

export interface PartDef {
  id: string // kebab-case คงที่
  object: THREE.Object3D // mesh หรือ group
  labelKey: string // i18n: ชื่อ + คำอธิบายสั้น
  detailKey?: string // i18n: คำอธิบายโหมดละเอียด
  group: string // ใช้กำหนดสีในธีม blueprint
  material: MaterialRole // 'steel' | 'shaft' | 'dark' | 'brass' | 'friction' | 'fork' | 'case' | …
  flowId?: string // ใช้กับ power flow
  clip?: boolean // โดน cutaway ไหม (เช่นเสื้อเกียร์)
}

export type ControlDef =
  | {
      kind: 'slider'
      id: string
      labelKey: string
      min: number
      max: number
      step: number
      unit?: string
      bind: string
    }
  | { kind: 'hold'; id: string; labelKey: string; hintKey?: string; bind: string; key?: string } // ปุ่มกดค้าง
  | {
      kind: 'segmented'
      id: string
      labelKey: string
      options: { value: string; labelKey: string }[]
      bind: string
    }
  | { kind: 'toggle'; id: string; labelKey: string; bind: string }
  | {
      kind: 'custom'
      id: string
      component: () => Promise<Component>
      props?: Record<string, unknown>
    }

export interface ReadoutDef {
  id: string
  labelKey: string
  get: () => string
  big?: boolean
  detailOnly?: boolean
}
export interface CameraView {
  id: string
  labelKey: string
  position: [number, number, number]
  target: [number, number, number]
}
```

ของส่วนกลางที่หน้ากลไกมีให้ทุกตัวอัตโนมัติ (ไม่ต้องประกาศใน controls): เล่น/หยุด, ความเร็วแอนิเมชัน 0.1×–1×, โหมดเสื้อ (ผ่าครึ่ง/ปิด/ซ่อน), ภาพแยกชิ้นส่วน, ป้ายชื่อ, ไฮไลต์เส้นทางกำลัง, ธีมภาพ และมุมกล้อง

**ภาพแยกชิ้นส่วน (exploded view):** แต่ละ `PartDef` ใส่ `explode?: [dx, dy, dz]` ได้ ระบบกลางจะ tween ทุกชิ้นไปตาม offset นี้ด้วย gsap ภายใน 0.8 วินาที และแสดงเส้นประบาง ๆ จากตำแหน่งเดิม

## 6. Stage และภาพ

### 6.1 Renderer

- `WebGLRenderer({ antialias: true, alpha: true })`, `ACESFilmicToneMapping`, `outputColorSpace = SRGBColorSpace`, `localClippingEnabled = true`
- Environment: `PMREMGenerator.fromScene(new RoomEnvironment(), 0.04)` สร้างครั้งเดียวต่อ session
- แสง: directional key `(4, 9, 7)` และ rim สีฟ้าอ่อน `(-8, 3, -6)` (ค่าความแรงอยู่ใน §6.2)
- **Adaptive DPR:** เริ่มที่ `min(devicePixelRatio, 2)` ถ้าค่าเฉลี่ย frame time 1 วินาทีเกิน 22ms ให้ลดทีละ 0.25 จนถึง 1 และถ้าต่ำกว่า 12ms ต่อเนื่อง 3 วินาทีให้เพิ่มกลับ
- หยุด render loop เมื่อแท็บถูกซ่อน (`visibilitychange`) และเมื่อ canvas ไม่อยู่ใน viewport (IntersectionObserver)
- เบราว์เซอร์ไม่รองรับ WebGL2: แสดงข้อความ "เบราว์เซอร์นี้แสดงภาพ 3 มิติไม่ได้" พร้อมรูปปกนิ่ง และข้อความทัวร์แบบอ่านอย่างเดียว

### 6.2 ธีมภาพ

ธีมหลักคือ **Studio มืด** ส่วน **Blueprint สว่าง** เป็นตัวเลือกรองที่ผู้ใช้สลับเองได้ (ปุ่ม "มุมมองแผนผัง") และใช้เป็นค่าเริ่มต้นเมื่อพิมพ์หน้าเว็บ

|            | Studio (ค่าเริ่มต้น)                                                                                                       | Blueprint                                                                                                                                                         |
| ---------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| พื้นหลัง      | radial-gradient `#252a33 → #111317`                                                                                    | `#eef3f9` + ตารางเส้น 24px/120px                                                                                                                                   |
| Exposure   | 0.9                                                                                                                    | 1.15                                                                                                                                                              |
| Key / Rim  | 1.6 / 0.8                                                                                                              | 2.2 / 0.3                                                                                                                                                         |
| วัสดุโลหะ    | metalness 1, roughness 0.26–0.35, envMapIntensity 0.7                                                                  | metalness 0, roughness 0.75, envMapIntensity 0.55                                                                                                                 |
| สีชิ้นส่วน     | เหล็ก `#a9afb8`, เพลา `#8a919b`, เหล็กเข้ม `#6d737c`, ทองเหลือง `#d4a637`, ผ้าคลัตช์ `#4a3c33`, ก้ามปู `#7d8794`, เสื้อ `#434a54` | ตามกลุ่ม: input `#7b61ff`, counter `#22a699`, main `#3d7bf0`, output `#3a4657`, synchro `#f2b632`, fork `#9aa5b3`, clutch `#c4577d`, idler `#147a70`, เสื้อ `#ffffff` |
| เส้นขอบ     | ไม่มี                                                                                                                    | `EdgesGeometry(geo, 38°)` สี `#1b2533` opacity 0.55 สร้างครั้งแรกที่สลับมาธีมนี้                                                                                            |
| เส้นทางกำลัง | emissive `#ff5a10` × (0.55 + 0.35·sin 4.2t) × 0.9                                                                      | emissive `#ff4f00` × ค่าเดียวกัน × 1.1                                                                                                                               |

UI token อยู่ใน `styles/tokens.css` ผ่าน `[data-look]` บน `<html>`:

- studio: bg `#111317`, panel `#171a20`, line `#2a2f38`, ink `#eef0f3`, mute `#9aa3ad`, accent `#ff6a1a`
- blueprint: bg `#e8eef6`, panel `#fff`, line `#d3dce8`, ink `#15202d`, mute `#5b6878`, accent `#ff4f00`

### 6.3 การโต้ตอบกับฉาก

- **กล้อง:** camera-controls ตั้ง `smoothTime 0.35` ทุกมุมสำเร็จรูปเรียก `setLookAt(..., true)` และระยะกล้องคูณด้วย `max(1, 1.55 / aspect)` เพื่อให้จอแคบเห็นครบ
- **Hover:** raycast ไม่เกินเฟรมละครั้ง แสดง tooltip (ชื่อ + คำอธิบาย 1 บรรทัด) พร้อม outline ของชิ้นนั้น ชิ้นที่ถูก clip ทิ้งต้องไม่ถูก pick (สำคัญ: raycast ของ three ไม่สนใจ clipping)
- **Click:** เลือกชิ้นส่วน กล้องค่อย ๆ หันไปหา เปิดการ์ดข้อมูลชิ้นนั้นใน panel และ (ในโหมดละเอียด) แสดง detailKey
- **Cutaway:** clipping plane `normal (0,0,-1)` ตัดครึ่งฝั่งที่หันเข้าหากล้องเริ่มต้นออก ใช้เฉพาะชิ้นที่ `clip: true`

### 6.4 เส้นทางกำลัง (power flow)

- กลไกคืนค่าเป็น `Set<flowId>` ทุกเฟรม ระบบกลางจะไล่ใส่ emissive ให้ทุก part ที่ flowId ตรงกัน
- ตัวเลือกเสริม (เฟส 4): เส้น `TubeGeometry` เรืองแสงวิ่งตามเส้นทาง โดยใช้ `dashOffset` เลื่อนให้เห็นทิศทางกำลัง

## 7. โหมดเล่นอิสระ

- Controls ของกลไกถูก render จาก `ControlDef[]` ตามลำดับที่ประกาศ
- ป้ายสถานะมุมซ้ายบนมาจาก `instance.status()`
- บับเบิลพ่อแสดง `instance.dadLine()` และเปลี่ยนเมื่อสถานะเปลี่ยน (fade 200ms)
- ปุ่มลัดของกลไกมาจาก `shortcuts` ส่วนปุ่มลัดกลางมีดังนี้: `Space` (ไม่ได้ใช้ในส่วนกลาง เพราะกลไกเอาไปใช้ได้), `C` เปลี่ยนโหมดเสื้อ, `E` แยกชิ้นส่วน, `L` ป้ายชื่อ, `P` เล่น/หยุด, `T` เปิด/ปิดทัวร์, `?` แสดงรายการปุ่มลัด
- ห้ามรับปุ่มลัดตอน focus อยู่ใน input

## 8. ระบบทัวร์ (`src/stage/tour/`)

```ts
export interface TourStep {
  id: string
  view: string | { position: Vec3; target: Vec3 } // มุมกล้อง
  state?: Record<string, unknown> // ตั้งค่าสถานะกลไกตอนเข้า step (เช่น { gear: 'N', clutch: 0 })
  actions?: TourAction[] // ลำดับเหตุการณ์ใน step (ใช้ gsap timeline)
  focus?: string[] // part ids ที่ไฮไลต์ outline
  dim?: boolean // ทำให้ชิ้นอื่นจางลงเหลือ opacity 0.25
  caseMode?: 'cut' | 'closed' | 'hidden'
  explode?: boolean
  timeScale?: number // ความเร็วแอนิเมชันใน step นี้
  dadKey: string // บับเบิลพ่อ (1–3 บับเบิลต่อ step คั่นด้วย actions)
  kidKey?: string // ฟองคำถามลูก แสดงก่อนบับเบิลพ่อ
  detailKey?: string // ข้อความโหมดละเอียด
  waitFor?: { kind: 'state'; key: string; equals: unknown; hintKey: string } // ให้ผู้ใช้ลองทำเองก่อนไปต่อ
}
export type TourAction =
  | { at: number; set: Record<string, unknown> } // เปลี่ยนสถานะกลไกที่เวลา at (วินาที)
  | { at: number; say: 'dad' | 'kid'; key: string }
  | { at: number; focus: string[] }
  | { at: number; view: string }
```

พฤติกรรมของทัวร์:

- TourPlayer มีหัวเรื่องของ step, จุดบอกความคืบหน้า, ปุ่มก่อนหน้า/ถัดไป, ปุ่มเล่นซ้ำ step และปุ่ม "ออกไปเล่นเอง" รองรับปุ่มลัด `←` `→`
- ไม่เลื่อนไป step ถัดไปเอง ผู้ใช้ต้องกด "ถัดไป" (ยกเว้น actions ภายใน step ที่เล่นตามเวลา)
- ถ้า step มี `waitFor` ปุ่มถัดไปจะเป็นสีจางและแสดง hint จนกว่าผู้ใช้จะทำสำเร็จ แต่ยังกด "ข้าม" ได้
- เข้า step ไหนก็ได้โดยตรงจาก URL `#tour-N` ดังนั้นสถานะต้องตั้งได้จาก `state` ของ step นั้นอย่างเดียว ไม่พึ่ง step ก่อนหน้า
- `prefers-reduced-motion`: กล้องตัดไปเลยแทนการเคลื่อน และ timeScale ไม่เกิน 0.3
- ออกจากทัวร์แล้วสถานะฉากคงไว้ตามที่เห็นล่าสุด

## 9. โหมดละเอียด

- สวิตช์ใน header จำค่าไว้ใน localStorage
- เมื่อเปิด: แสดง readouts ที่เป็น `detailOnly`, แสดง `detailKey` ใต้บับเบิลพ่อในทัวร์, tooltip แสดงชื่ออังกฤษกำกับ และการ์ดชิ้นส่วนแสดงสเปก (จำนวนฟัน, โมดูล, มุมเฉียง)

## 10. i18n

- ข้อความระดับเว็บอยู่ใน `src/locales/{th,en}.json` ส่วนข้อความของกลไกอยู่ใน `src/mechanisms/<cat>/<id>/i18n/{th,en}.json` และโหลดแบบ lazy เข้า namespace `mech.<id>`
- ตัวเลขใช้ `Intl.NumberFormat(locale)` และหน่วยแสดงตามภาษา (km/h, rpm เหมือนกันทั้งสองภาษา)
- **Test บังคับ:** key ของ th และ en ต้องตรงกันทุกไฟล์ และห้ามมีค่าว่าง
- `<html lang>` เปลี่ยนตามภาษา และ `<title>` / meta description มาจาก i18n

## 11. เสียง (`src/stage/audio.ts`)

- ใช้ Web Audio API สังเคราะห์เสียงล้วน ห้ามใช้ไฟล์เสียง
- ปิดเสียงเป็นค่าเริ่มต้น และสร้าง `AudioContext` เฉพาะหลังผู้ใช้กดปุ่มเปิดเสียงครั้งแรก
- กลไกส่งพารามิเตอร์ให้ audio engine ผ่าน `instance.audio?(): AudioParams` ทุกเฟรม ส่วน engine จัดการ smoothing เอง (`setTargetAtTime`, time constant 0.05)
- Master gain ไม่เกิน 0.35 และมี limiter (`DynamicsCompressorNode`)

## 12. แผนงานเป็นเฟส (หยุดให้ตรวจหลังจบทุกเฟส)

| เฟส | งาน                                                                                                                                                                  | เสร็จเมื่อ                                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 0   | Scaffold: Vite + Vue + TS + router + i18n + Pinia + ESLint/Prettier + Vitest + Playwright, tokens.css, SiteHeader, หน้าเปล่าทั้ง 3 แบบ และ deploy ขึ้น Cloudflare Pages ได้ | `npm run build` ผ่าน, เปิดได้ทุก route ทั้ง th/en                        |
| 1   | `stage/` + `kit/` (involute gears, lathe, bearing) + looks + picking + cutaway พร้อม unit test ของ kit                                                                | หน้า dev `/_kit` แสดงเฟืองคู่หนึ่งขบกันหมุนได้ และ test ผ่าน                 |
| 2   | เกียร์ธรรมดา: build + model + controls + ShifterH + readouts + power flow (ย้ายจากต้นแบบ)                                                                                | ทำได้ครบเท่าต้นแบบ และผ่านเกณฑ์ใน `manual-gearbox.md` §10 ส่วน "เล่นอิสระ" |
| 3   | ระบบทัวร์ + ทัวร์เกียร์ 9 step (ไทยและอังกฤษ) + ฉากซูมดูข้างในซินโคร                                                                                                            | เล่นทัวร์ได้จบ, เปิดจาก `#tour-N` ได้ทุก step                             |
| 4   | โหมดละเอียด, exploded view, outline, เสียง, เส้นทางกำลังแบบ tube                                                                                                         | ผ่านเกณฑ์ทั้งหมดใน `manual-gearbox.md` §10                             |
| 5   | หน้าแรก + หน้าหมวด + การ์ด "เร็ว ๆ นี้" + `scripts/thumbs.ts` + SEO meta/OG + Cloudflare Web Analytics + favicon                                                           | Lighthouse (desktop) Performance ≥ 85, Accessibility ≥ 95          |

## 13. คุณภาพ

**ประสิทธิภาพ**

- 60fps บนโน้ตบุ๊กทั่วไปที่มี iGPU (เช่น Intel Iris Xe) ที่ 1440×900
- JS เริ่มต้นของหน้าแรก (gzip) ≤ 180KB ไม่รวม three ส่วน three กับโค้ดกลไกโหลดเฉพาะหน้าที่ใช้
- จำนวน draw call ของกลไกหนึ่งตัว ≤ 250

**การเข้าถึง (accessibility)**

- ทุก control ใช้คีย์บอร์ดได้ มี focus ที่มองเห็นชัด และปุ่มมีขนาดอย่างน้อย 44px
- คันเกียร์ตัว H เป็น `role="radiogroup"` และใช้ลูกศรเลือกได้
- ข้อความในบับเบิลพ่อเป็น `aria-live="polite"`
- รองรับ `prefers-reduced-motion` และ contrast ผ่าน WCAG AA ทั้งสองธีม

**การทดสอบ**

- Vitest: kit/gears (ดู `manual-gearbox.md` §9), model ของแต่ละกลไก, i18n key parity
- Playwright smoke:
  - ทุก route โหลดได้โดยไม่มี console error
  - canvas ไม่ว่าง (อ่าน pixel ด้วย `preserveDrawingBuffer` เฉพาะตอนเทสต์)
  - กด `1` แล้ว readout เปลี่ยนเป็น 1
  - เข้า-ออกหน้ากลไก 5 รอบแล้ว `renderer.info.memory.geometries` กลับมาเท่าเดิม

**Analytics และ deploy**

- Cloudflare Web Analytics (snippet ไม่ใช้คุกกี้) ใส่เฉพาะ production build
- Cloudflare Pages: build command `npm run build`, output `dist`, Node 22
- SEO: แต่ละ route มี title/description/OG ของตัวเอง โดยรูป OG ใช้ไฟล์จาก `public/thumbs`
