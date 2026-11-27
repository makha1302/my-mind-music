import { diagramWindow } from '../lib/music/guitar'

// รูปท่าจับคอร์ด (chord diagram) แบบที่เห็นในหนังสือกีตาร์: เส้นตั้ง = สาย (ซ้ายสุด = E ต่ำ), เส้นนอน = ช่อง
// ด้านบน: X = ไม่ดีด, O = สายเปิด / จุดดำ = ช่องที่กด / ตัวเลขซ้าย = ช่องเริ่มต้น (ถ้าไม่ได้เริ่มที่หัวกีตาร์)
//
// ใช้ได้ 2 แบบ:
// - รูปเฉยๆ (ส่งแค่ voicing)
// - แตะแก้ได้ (ส่ง onTapFret / onTapTop) ใช้ในหน้าสร้างคอร์ดเอง

const LEFT = 16
const TOP = 22
const STRING_GAP = 14
const FRET_GAP = 17

export default function ChordDiagram({ voicing, startFret: forcedStart, frets: forcedFrets, onTapFret, onTapTop, className = '' }) {
  const auto = diagramWindow(voicing)
  const startFret = forcedStart ?? auto.startFret
  const frets = forcedFrets ?? auto.frets
  const width = LEFT + STRING_GAP * 5 + 12
  const height = TOP + FRET_GAP * frets + 6
  const x = (string) => LEFT + string * STRING_GAP
  const y = (row) => TOP + row * FRET_GAP
  const editable = Boolean(onTapFret)

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={`text-neutral-100 ${className}`} role="img" aria-label="รูปท่าจับคอร์ด">
      {/* หัวกีตาร์ (เส้นหนา) หรือเลขช่องเริ่มต้น */}
      {startFret === 1 ? (
        <rect x={x(0) - 1} y={y(0) - 3} width={STRING_GAP * 5 + 2} height={3.5} className="fill-current" />
      ) : (
        <text x={LEFT - 6} y={y(0.5) + 3.5} textAnchor="end" className="fill-neutral-400 text-[9px]">
          {startFret}
        </text>
      )}

      {Array.from({ length: frets + 1 }, (_, row) => (
        <line key={`f${row}`} x1={x(0)} x2={x(5)} y1={y(row)} y2={y(row)} className="stroke-neutral-500" strokeWidth={1} />
      ))}
      {Array.from({ length: 6 }, (_, string) => (
        <line key={`s${string}`} x1={x(string)} x2={x(string)} y1={y(0)} y2={y(frets)} className="stroke-neutral-400" strokeWidth={1} />
      ))}

      {voicing.map((fret, string) => {
        if (fret < 0) {
          return (
            <text key={string} x={x(string)} y={TOP - 8} textAnchor="middle" className="fill-neutral-400 text-[10px]">
              ×
            </text>
          )
        }
        if (fret === 0) {
          return <circle key={string} cx={x(string)} cy={TOP - 11} r={3.5} className="fill-none stroke-neutral-300" strokeWidth={1.2} />
        }
        const row = fret - startFret
        if (row < 0 || row >= frets) return null
        return <circle key={string} cx={x(string)} cy={y(row + 0.5)} r={5.2} className="fill-current" />
      })}

      {/* พื้นที่แตะ (โปร่งใส) วางทับบนสุด */}
      {editable &&
        Array.from({ length: 6 }, (_, string) => (
          <g key={`tap${string}`}>
            <rect
              x={x(string) - STRING_GAP / 2}
              y={0}
              width={STRING_GAP}
              height={TOP - 2}
              fill="transparent"
              className="cursor-pointer"
              onClick={() => onTapTop?.(string)}
            />
            {Array.from({ length: frets }, (_, row) => (
              <rect
                key={row}
                x={x(string) - STRING_GAP / 2}
                y={y(row)}
                width={STRING_GAP}
                height={FRET_GAP}
                fill="transparent"
                className="cursor-pointer"
                onClick={() => onTapFret(string, startFret + row)}
              />
            ))}
          </g>
        ))}
    </svg>
  )
}
