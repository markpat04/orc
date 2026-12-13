import { ArrowUpRight, Play, RotateCcw } from "lucide-react";
import { LESSONS, BASIC_PATTERN_POINTS } from "./pedagogy";
import type { LessonId } from "./pedagogy";

interface Props {
  lesson: LessonId;
  onLesson: (id: LessonId) => void;
  meter: number;
  handedness: "left" | "right";
  beatIndex: number | null;
  feedback: string;
  cameraReady: boolean;
  armed: boolean;
  onArm: () => void;
  onReset: () => void;
}
export default function TrainingPanel({
  lesson,
  onLesson,
  meter,
  handedness,
  beatIndex,
  feedback,
  cameraReady,
  armed,
  onArm,
  onReset,
}: Props) {
  const current = LESSONS.find((item) => item.id === lesson)!;
  const points = BASIC_PATTERN_POINTS[meter as 2 | 3 | 4];
  const directions =
    meter === 2
      ? "ลง → ขึ้น"
      : meter === 3
        ? "ลง → ออก → ขึ้น"
        : "ลง → เข้า → ออก → ขึ้น";
  return (
    <section className="training-panel" aria-label="Conducting study">
      <div className="training-heading">
        <div>
          <span className="eyebrow">
            SOURCE-BASED STUDY · EXPERIMENTAL OBSERVATIONS
          </span>
          <h2>ฝึกจากหลักการอำนวยเพลง</h2>
        </div>
        <label>
          หัวข้อฝึก
          <select
            aria-label="Study topic"
            value={lesson}
            onChange={(event) => onLesson(event.target.value as LessonId)}
          >
            {LESSONS.map((item) => (
              <option value={item.id} key={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="training-body">
        <div className="pattern-reference">
          <svg
            viewBox="0 0 210 165"
            role="img"
            aria-label={`${meter} beat pattern, conductor perspective`}
          >
            <defs>
              <marker
                id="study-arrow"
                markerWidth="6"
                markerHeight="6"
                refX="5"
                refY="3"
                orient="auto"
              >
                <path d="M0 0 6 3 0 6" fill="#768866" />
              </marker>
            </defs>
            <g
              transform={
                handedness === "left"
                  ? "translate(210 0) scale(-1 1)"
                  : undefined
              }
            >
              {points.map(([x, y], index) => {
                const next = points[(index + 1) % points.length];
                return (
                  <path
                    key={index}
                    d={`M${x} ${y} L${next[0]} ${next[1]}`}
                    fill="none"
                    stroke="#abb99c"
                    strokeWidth="1.5"
                    markerEnd="url(#study-arrow)"
                  />
                );
              })}
              {points.map(([x, y], index) => (
                <g key={index}>
                  <circle
                    cx={x}
                    cy={y}
                    r="13"
                    fill={beatIndex === index + 1 ? "#d5e9bd" : "#f2f4e9"}
                    stroke="#a7b397"
                  />
                  <text
                    x={x}
                    y={y + 4}
                    textAnchor="middle"
                    fontSize="12"
                    fill="#405135"
                    transform={
                      handedness === "left"
                        ? `translate(${2 * x} 0) scale(-1 1)`
                        : undefined
                    }
                  >
                    {index + 1}
                  </text>
                </g>
              ))}
            </g>
          </svg>
          <strong>
            {meter}/4 · {directions}
          </strong>
          <span>
            มุมมองผู้ควบคุมวง · มือ{handedness === "right" ? "ขวา" : "ซ้าย"}
          </span>
          <small>แผนผังทิศทาง ไม่ใช่เส้นทางบังคับ</small>
        </div>
        <div className="lesson-content">
          <p>{current.principle}</p>
          <p className="practice-step">{current.practice}</p>
          <p className="study-limit">{current.observation}</p>
          <a href={current.source} target="_blank" rel="noreferrer">
            {current.sourceName}
            <ArrowUpRight size={13} />
          </a>
          <div className="training-actions">
            <button
              className="primary"
              disabled={
                !cameraReady ||
                armed ||
                !["pattern", "preparation"].includes(lesson)
              }
              onClick={onArm}
            >
              <Play size={14} />
              {armed ? "พร้อมรับ preparation…" : "เตรียมรับจังหวะเข้า"}
            </button>
            <button className="small-button" onClick={onReset}>
              <RotateCcw size={14} />
              เริ่มสังเกตใหม่
            </button>
          </div>
          <div className="training-feedback" role="status">
            {cameraReady
              ? feedback
              : "เปิดกล้องเพื่อสังเกตการเคลื่อนไหว หรือกด ▶ เพื่อฟังบทฝึกก่อน"}
          </div>
        </div>
      </div>
      <p className="training-disclaimer">
        อ้างอิงหลักการจริง แต่ยังไม่ผ่านการรับรองจากครู ไม่ตัดสินเทคนิคว่าถูก 100%
        และไม่ประเมินสายตา ลมหายใจ หรือปลายไม้จากเว็บแคมนี้
      </p>
    </section>
  );
}
