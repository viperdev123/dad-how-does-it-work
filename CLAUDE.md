# CLAUDE.md — Dad, How Does It Work? / พ่อ อันนี้ทำงานยังไง?

เว็บอธิบายการทำงานของกลไกด้วยแอนิเมชัน 3 มิติ แบ่งตามหมวด (รถยนต์, ของใช้ในบ้าน, …)
ผู้ชมหลักคือคนทั่วไป และมีโหมดละเอียดไว้สำหรับคนที่อยากรู้ลึก หน้าแรกที่ต้องทำคือ **เกียร์ธรรมดา 5 สปีด + R**

อ่านไฟล์เหล่านี้ก่อนเริ่มงานทุกครั้ง:

- `docs/SPEC.md` — สเปกระดับเว็บ (หมวด, routing, i18n, ระบบทัวร์, ระบบโมดูลกลไก)
- `docs/mechanisms/<id>.md` — สเปกของกลไกที่กำลังทำ
- `docs/reference/gearbox-prototype.html` — ต้นแบบที่ทดสอบแล้ว คณิตศาสตร์ของเฟือง, ค่าแสง และโมเดลการเปลี่ยนเกียร์ในไฟล์นี้ถูกต้อง ให้ย้ายมาใช้ได้เลย ไม่ต้องคิดใหม่

## กฎเหล็ก

1. **ไม่มี asset จากภายนอก** ห้ามมีไฟล์ .glb/.gltf/.obj, texture, HDR, รูปภาพ หรือไฟล์เสียงที่ดาวน์โหลดมา ทุกอย่างต้องสร้างจากโค้ด ได้แก่ geometry, วัสดุ, environment (`RoomEnvironment`), เสียง (Web Audio) และโลโก้ (SVG ที่เขียนเอง) ส่วนรูปปกการ์ดให้ render จากฉากของเราเองด้วยสคริปต์ (ดู SPEC)
2. **ใช้ไลบรารีที่มีอยู่ก่อนเขียนเอง** ใช้ชุดที่กำหนดไว้ด้านล่าง ถ้าจะเพิ่มไลบรารีใหม่ ให้ถามก่อน ยกเว้นเดียวที่อนุญาตให้เขียนเองคือตัวสร้างเฟือง involute (ไม่มีไลบรารีที่ดีพอ)
3. **ความถูกต้องทางกลไกมาก่อนความสวย** อัตราทด ทิศการหมุน และการขบกันของฟัน ต้องถูกต้องตามจริง และมี unit test ยืนยัน
4. **กลไกใหม่ต้องเพิ่มได้โดยไม่แก้โค้ดส่วนกลาง** ถ้าต้องแก้ไฟล์นอก `src/mechanisms/<category>/<id>/` เพื่อเพิ่มกลไก แปลว่าโครงสร้างผิด ให้แก้ที่โครงสร้าง
5. **ทุกข้อความที่ผู้ใช้เห็นต้องผ่าน i18n** (ไทยและอังกฤษ) ห้าม hardcode ข้อความใน component หรือในโค้ด 3D
6. **ทัวร์คือข้อมูล ไม่ใช่โค้ด** สคริปต์ทัวร์เป็นไฟล์ `tour.ts` ที่ export array ของ step ส่วน engine ของทัวร์เป็นของส่วนกลาง

## Stack

| งาน         | ใช้                                                                              |
| ----------- | ------------------------------------------------------------------------------- |
| แอป         | Vue 3 (`<script setup>` + Composition API), Vite, TypeScript strict             |
| สถานะ       | Pinia (สถานะ UI ระดับแอป), `reactive` ในโมดูลกลไก (สถานะของฉาก)                   |
| Routing     | vue-router (history mode)                                                       |
| ภาษา        | vue-i18n (Composition API mode, `legacy: false`)                                |
| 3D          | three (pin เวอร์ชันเดียวทั้งโปรเจกต์) — `OrbitControls` ไม่ใช้ ใช้ `camera-controls` แทน |
| กล้อง/ทัวร์    | camera-controls (กล้องเคลื่อนนุ่ม), gsap (timeline ของทัวร์และแอนิเมชันกลไก)             |
| เอฟเฟกต์     | postprocessing (OutlineEffect สำหรับ hover/เลือกชิ้น)                               |
| ตัด/เจาะ     | three-bvh-csg (เฉพาะชิ้นที่ทำด้วย Lathe/Extrude ไม่ได้)                                |
| ยูทิล         | @vueuse/core                                                                    |
| Debug       | tweakpane (โหลดเฉพาะ `import.meta.env.DEV`)                                     |
| ทดสอบ       | Vitest (unit), Playwright (smoke)                                               |
| Lint/Format | ESLint (flat config, `@vue/eslint-config-typescript`) + Prettier                |
| Deploy      | Cloudflare Pages (static, ไม่มี backend)                                          |

ไม่ใช้ TresJS, ไม่ใช้ UI framework หนัก ๆ (Vuetify/Element) และ CSS เขียนเองด้วย CSS variables + `<style scoped>`

## โครงสร้างโฟลเดอร์

```
src/
  app/                  # App.vue, router.ts, i18n.ts, main.ts
  pages/                # HomePage.vue, CategoryPage.vue, MechanismPage.vue, NotFound.vue
  components/           # UI ทั่วไป: SiteHeader, Breadcrumb, MechanismCard, DadBubble, Readout, Segmented, HoldButton …
  stage/                # แกนกลาง 3D ที่ทุกกลไกใช้ร่วมกัน
    Stage.ts            # renderer, scene, env, resize, adaptive DPR, render loop, dispose
    camera.ts           # wrapper ของ camera-controls + ระบบมุมกล้องสำเร็จรูป
    picking.ts          # raycast hover/click → part id
    outline.ts          # postprocessing outline
    looks.ts            # ธีมภาพ (studio / blueprint) + material factory
    powerFlow.ts        # ระบบไฮไลต์เส้นทางกำลัง
    cutaway.ts          # clipping plane / โหมดเสื้อ (cut / closed / hidden)
    audio.ts            # Web Audio engine (สังเคราะห์เสียง, mute เป็นค่าเริ่มต้น)
    tour/               # TourEngine.ts, types.ts, TourPlayer.vue
  kit/                  # ชิ้นส่วน 3D ที่ reuse ได้ข้ามกลไก
    gears/involute.ts   # gearShape(), gearGeometry() (spur/helical), meshAngle()
    gears/involute.test.ts
    lathe.ts            # latheX(), ringX(), cylX()
    bearing.ts          # ลูกปืนแบบ InstancedMesh
    fasteners.ts        # bolt ring ฯลฯ
  mechanisms/
    registry.ts         # รายการกลไกทั้งหมด (lazy import) — ไฟล์เดียวที่แตะเมื่อเพิ่มกลไก
    types.ts            # MechanismModule, MechanismInstance, ControlDef, ReadoutDef, TourStep
    car/
      manual-gearbox/
        index.ts        # export default MechanismModule
        spec.ts         # ตัวเลขทั้งหมด (จำนวนฟัน, ตำแหน่ง, อัตราทด) — single source of truth
        build.ts        # สร้าง geometry/scene graph
        model.ts        # โมเดลการเคลื่อนที่ + state machine การเปลี่ยนเกียร์ (ไม่มี three ในไฟล์นี้)
        model.test.ts
        controls.ts     # ControlDef[] + ReadoutDef[]
        tour.ts         # TourStep[]
        parts.ts        # รายชื่อชิ้นส่วน → i18n key, กลุ่มสี, flow id
        ShifterH.vue    # คันเกียร์ตัว H (custom control)
        i18n/th.json
        i18n/en.json
  locales/th.json, en.json   # ข้อความระดับเว็บ
  styles/tokens.css          # สี/ฟอนต์/ระยะ ของทั้งสองธีม
docs/
scripts/thumbs.ts            # render รูปปกการ์ดด้วย Playwright
public/thumbs/               # ผลลัพธ์จาก scripts/thumbs.ts (commit ได้)
```

## Contract ของโมดูลกลไก (ย่อ — รายละเอียดใน SPEC §5)

```ts
export interface MechanismModule {
  id: string // 'manual-gearbox'
  category: CategoryId // 'car' | 'home'
  status: 'ready' | 'soon'
  i18n: () => Promise<{ th: object; en: object }>
  load?: () => Promise<{ create: (ctx: StageContext) => MechanismInstance }>
}
```

`MechanismPage.vue` ห้ามรู้จักกลไกตัวใดเป็นพิเศษ ให้อ่าน `controls`, `readouts`, `views`, `tour` และ `parts` จาก instance แล้ว render ผ่าน component กลางทั้งหมด

## มาตรฐานโค้ด

- TypeScript strict ห้ามใช้ `any` ยกเว้นที่ขอบของไลบรารี โดยต้องมี comment อธิบาย
- ไฟล์ `model.ts` ต้องเป็น pure logic ไม่ import three และทดสอบได้ใน Node
- ตัวเลขทางกลไกต้องอยู่ใน `spec.ts` ที่เดียว ห้ามมี magic number ใน `build.ts`
- ทุก geometry/material ที่สร้างต้อง dispose ตอนออกจากหน้า (`instance.dispose()`) และต้องมี test ใน Playwright ว่าเข้า-ออกหน้า 5 รอบแล้ว `renderer.info.memory` ไม่โต
- หนึ่ง part มีหนึ่ง material instance เพื่อให้ไฮไลต์ทีละชิ้นได้ ส่วน geometry ใช้ร่วมกันได้
- ใช้ `InstancedMesh` กับชิ้นเล็กที่ซ้ำกันเกิน 8 ชิ้น (ลูกปืน, น็อต, นิ้วสปริงไดอะแฟรม)
- ชื่อ part id เป็น kebab-case และคงที่ เพราะใช้อ้างอิงใน tour, i18n และ power flow
- Commit message เป็นภาษาอังกฤษ รูปแบบ Conventional Commits

## คำสั่ง

```
npm run dev        # dev server
npm run build      # type-check + build
npm run test       # vitest
npm run test:e2e   # playwright smoke
npm run thumbs     # render รูปปกการ์ดลง public/thumbs
npm run lint
```

## วิธีทำงาน

- ทำทีละเฟสตาม `docs/SPEC.md` §12 จบแต่ละเฟสแล้ว**หยุดและสรุป**ให้ผมตรวจก่อน (สิ่งที่ทำ, วิธีลองดู, สิ่งที่ยังค้าง)
- ก่อนเริ่มแต่ละเฟส ให้เขียนแผนสั้น ๆ ก่อน ถ้ามีจุดที่สเปกไม่ชัดหรือขัดกันเอง ให้ถาม อย่าเดา
- เวลาย้ายโค้ดจากต้นแบบ ให้คงคณิตศาสตร์ไว้ตามเดิม แต่จัดโครงสร้างใหม่ตามโฟลเดอร์ด้านบน
- ทุกครั้งที่แก้โมเดลหรือเรขาคณิตของเฟือง ต้องรัน `npm run test` ให้ผ่านก่อนรายงานว่าเสร็จ
