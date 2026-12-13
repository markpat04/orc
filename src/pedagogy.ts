export type LessonId =
  | "preparation"
  | "pattern"
  | "release"
  | "dynamics"
  | "fermata"
  | "cue"
  | "articulation";
export interface Lesson {
  id: LessonId;
  title: string;
  principle: string;
  practice: string;
  observation: string;
  source: string;
  sourceName: string;
}
export const LESSONS: Lesson[] = [
  {
    id: "preparation",
    title: "Preparation · เตรียมเข้า",
    principle:
      "ท่าเตรียมสื่อ tempo, dynamics และ character ก่อนเสียงเริ่ม ทิศทางขึ้นอยู่กับจุดเข้าของเพลง ไม่ใช่การแบมือค้างสูงตายตัว",
    practice:
      "บทฝึกนี้เริ่มจังหวะ 1: กดเตรียมรับจังหวะ ทำ preparation แล้วให้ downbeat โดยไม่ต้องแบฝ่ามือเข้ากล้อง",
    observation:
      "ระบบทดลองตรวจการเคลื่อนข้อมือสำหรับการเข้า beat 1 เท่านั้น ยังไม่ประเมินลมหายใจ สายตา หรือความชัดเจนทางดนตรี",
    source:
      "https://conductit.eu/study-room/technique/technique-1/preparatory-gesture/",
    sourceName: "ConductIT · Preparatory gesture",
  },
  {
    id: "pattern",
    title: "Beat patterns · รูปแบบจังหวะ",
    principle:
      "แบบพื้นฐาน 2, 3 และ 4 มีทิศทางร่วม แต่ legato และ staccato ใช้เส้นทางและการเคลื่อนไหวต่างกันได้",
    practice:
      "เลือกเพลง 2/4, 3/4 หรือ 4/4 แล้วดูแผนผังจากมุมมองผู้ควบคุมวง เคลื่อนอย่างผ่อนคลาย ไม่ต้องลากทับเส้นให้ตรงทุกจุด",
    observation:
      "ตรวจลำดับทิศทางและช่วงเวลาคร่าว ๆ จากข้อมือ 2D เท่านั้น ข้อสังเกตไม่ใช่คะแนนความถูกต้องของเทคนิค",
    source:
      "https://conductit.eu/study-room/technique/technique-1/basic-beat-patterns/",
    sourceName: "ConductIT · Basic Beat Patterns",
  },
  {
    id: "release",
    title: "Release · จบเสียง",
    principle:
      "การจบเสียงต้องสื่อเวลาที่ต้องการและมักมีการเตรียม รูปร่างท่าตัดเสียงมีหลายแบบ ใช้มือหนึ่งหรือสองมือได้",
    practice:
      "เลือกจุดจบในสกอร์ ฝึก preparation และ release ของคุณ ใช้ Pause เป็นปุ่มตอบสนองของวงจำลองในระหว่างตรวจเทคนิคกับครู",
    observation: "ยังไม่มีการอ่าน cutoff อัตโนมัติ ไม่ใช้กำมือค้างเป็นเกณฑ์ว่าท่าจบถูกหรือผิด",
    source:
      "https://conductit.eu/study-room/technique/technique-1/stopping-the-sound/",
    sourceName: "ConductIT · Stopping the Sound",
  },
  {
    id: "dynamics",
    title: "Dynamics & balance · สมดุลเสียง",
    principle:
      "ความดังสัมพันธ์กับสกอร์ การตีความ และกลุ่มที่สื่อสารด้วย การยกมือสูงหรือทำท่าใหญ่ไม่ได้แปลว่าดังเสมอ",
    practice:
      "เลือกกลุ่มบนเวที ปรับระดับเสียงของกลุ่มนั้น แล้วลองอำนวย phrase เปรียบเทียบ forte/piano โดยฟังสมดุลทั้งวง",
    observation:
      "ระดับเสียงแยกกลุ่มควบคุมด้วยแผง mixer ยังไม่อ้างว่าอ่านเจตนาความดังจากมือได้อย่างน่าเชื่อถือ",
    source:
      "https://conductit.eu/study-room/technique/technique-3/3-3-dynamics/",
    sourceName: "ConductIT · Dynamics",
  },
  {
    id: "fermata",
    title: "Fermata · ค้างและเดินต่อ",
    principle:
      "หลัง fermata อาจตัดเสียงแล้วเตรียมใหม่ ตัดและเตรียมพร้อมกัน หรือเดินต่อโดยไม่ตัด ขึ้นกับดนตรี",
    practice:
      "ขณะวงเล่น กด Hold sound เพื่อค้างเสียงปัจจุบัน แล้ว Resume เพื่อเดินต่อ ฝึกท่าที่เลือกไว้กับครูหรือผู้ช่วย",
    observation:
      "ปุ่ม hold/resume เป็นตัวควบคุมซ้อม ไม่ได้ตรวจจับความหมายของมือที่หยุดนิ่งอัตโนมัติ",
    source:
      "https://conductit.eu/study-room/technique/technique-3/3-2-fermatas/",
    sourceName: "ConductIT · Fermatas",
  },
  {
    id: "cue",
    title: "Cueing · ให้กลุ่มเข้า",
    principle:
      "Cue มีเป้าหมายและจังหวะเตรียม สายตาและลมหายใจช่วยสื่อการเข้า ต้องอ้างอิง part และจุดเข้าจริง",
    practice:
      "เลือกกลุ่มและดูโน้ต part นั้น ฝึกเตรียมก่อนจุดเข้า กลุ่มที่เปิดเสียงจะเล่นตามสกอร์ ไม่สร้างโน้ตใหม่จากการชี้",
    observation:
      "ยังไม่ตรวจสายตาหรือลมหายใจ โหมดฝึกไม่ใช้ช่องกล้องสี่ช่องเป็นการ cue ของวาทยกร",
    source:
      "https://conductit.eu/study-room/technique/technique-1/1-8-the-non-baton-hand/",
    sourceName: "Frances Fonza · Preps, Cues and Releases",
  },
  {
    id: "articulation",
    title: "Articulation & phrasing · ลักษณะเสียง",
    principle:
      "ท่าต่อเนื่องหรือกระชับช่วยสื่อ character แต่ phrasing อาศัยการตีความและบริบทสกอร์ ไม่มีรูปมือเดียวที่แปลได้ทุกเพลง",
    practice:
      "เลือกกลุ่ม ตั้ง Neutral/Legato/Staccato แล้วฟังความต่างของความยาวโน้ต ฝึกท่าที่สื่อผลลัพธ์นั้น",
    observation:
      "เสียงสังเคราะห์จำลองความยาวโน้ต ไม่ใช่การจำลองคันชักจริง และยังไม่อนุมาน articulation จากท่า",
    source:
      "https://conductit.eu/study-room/technique/technique-4/4-1-phrasing/",
    sourceName: "ConductIT · Phrasing",
  },
];

export const BASIC_PATTERN_POINTS: Record<
  2 | 3 | 4,
  readonly (readonly [number, number])[]
> = {
  2: [
    [100, 135],
    [100, 20],
  ],
  3: [
    [100, 135],
    [160, 105],
    [100, 20],
  ],
  4: [
    [100, 135],
    [40, 105],
    [160, 105],
    [100, 20],
  ],
};
