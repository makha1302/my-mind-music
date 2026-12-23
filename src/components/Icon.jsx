// ไอคอนทั้งแอป วาดเส้นหนาเท่ากันหมด (แทนอีโมจิ ซึ่งหน้าตาไม่เหมือนกันในแต่ละเครื่องและสีตีกับธีม)
// เพิ่มไอคอน: วาดในกรอบ 24×24 ใส่ใน PATHS / ตกแต่งล้วนๆ เสมอ ปุ่มที่มีแต่ไอคอนต้องใส่ aria-label เอง
const PATHS = {
  // เมนูหลัก
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></>,
  folder: <path d="M3.5 7a2 2 0 0 1 2-2h3.6l2.2 2.5h7.2a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />,
  song: <><path d="M6 3.5h9l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19V4.5" /><path d="M8.5 9h4M8.5 12.5h7M8.5 16h5" /></>,
  chord: <><path d="M5.5 4.5h13" strokeWidth="2.6" /><path d="M5.5 4.5v15M12 4.5v15M18.5 4.5v15M5.5 12h13" /><circle cx="12" cy="8.3" r="2" fill="currentColor" stroke="none" /><circle cx="18.5" cy="15.8" r="2" fill="currentColor" stroke="none" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5c0-3.8 3.4-5.8 7.5-5.8s7.5 2 7.5 5.8" /></>,
  // ทั่วไป
  back: <path d="m15 5-7 7 7 7" />,
  left: <path d="M19 12H5m6-6-6 6 6 6" />,
  right: <path d="M5 12h14m-6-6 6 6-6 6" />,
  down: <path d="m6 9.5 6 6 6-6" />,
  more: <><circle cx="5.5" cy="12" r="1.6" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" /><circle cx="18.5" cy="12" r="1.6" fill="currentColor" stroke="none" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>,
  trash: <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.5h6.4a1.5 1.5 0 0 0 1.5-1.5l.8-12M10 11v5.5M14 11v5.5" />,
  share: <><path d="M12 14.5v-11M8 7l4-3.5L16 7" /><path d="M6 11H5v9.5h14V11h-1" /></>,
  upload: <><path d="M12 15.5V4.5M7.5 9 12 4.5 16.5 9" /><path d="M4.5 19.5h15" /></>,
  download: <><path d="M12 4.5v11M7.5 11l4.5 4.5 4.5-4.5" /><path d="M4.5 19.5h15" /></>,
  copy: <><rect x="8.5" y="8.5" width="12" height="12" rx="2" /><path d="M15.5 8.5v-3a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3" /></>,
  image: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="8.7" cy="9.5" r="1.5" /><path d="m4 17 4.8-4.5 3.4 3 3.3-3.5 4.7 4.5" /></>,
  print: <><path d="M7 8.5v-5h10v5M7 17H5a1.5 1.5 0 0 1-1.5-1.5v-5A2 2 0 0 1 5.5 8.5h13a2 2 0 0 1 2 2v5A1.5 1.5 0 0 1 19 17h-2" /><path d="M7 14h10v6.5H7z" /></>,
  transpose: <path d="M7 20V4M3.5 7.5 7 4l3.5 3.5M17 4v16M13.5 16.5 17 20l3.5-3.5" />,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
  flask: <path d="M9.5 3.5h5M10.5 3.5v6L5 18.6a1.3 1.3 0 0 0 1.1 1.9h11.8a1.3 1.3 0 0 0 1.1-1.9L13.5 9.5v-6M7.7 15h8.6" />,
  help: <><circle cx="12" cy="12" r="8.5" /><path d="M9.5 9.7a2.6 2.6 0 1 1 3.7 2.3c-.8.4-1.2.9-1.2 1.8" /><circle cx="12" cy="16.7" r=".9" fill="currentColor" stroke="none" /></>,
  sync: <><path d="M19.5 11A7.5 7.5 0 0 0 6 7.3L4 9.5M4.5 13A7.5 7.5 0 0 0 18 16.7l2-2.2" /><path d="M4 5v4.5h4.5M20 19v-4.5h-4.5" /></>,
  grip: <>{[7, 12, 17].flatMap((y) => [9, 15].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.3" fill="currentColor" stroke="none" />))}</>,
  // สถานะซิงก์
  waiting: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  cloud: <path d="M7 18a4.5 4.5 0 0 1-.5-8.97A6 6 0 0 1 18 9.5a4.25 4.25 0 0 1-.5 8.5z" />,
  // เสียง
  play: <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" strokeWidth="1" />,
  stop: <rect x="6.5" y="6.5" width="11" height="11" rx="1.5" fill="currentColor" stroke="none" />,
  guitar: <><path d="m20.5 3.5-7.7 7.7" /><path d="M13.5 9.5c-1.5-1.2-3.6-1-4.7.4-.7.9-.8 1.7-2.1 2.1-1.5.4-3.2 1.3-3.2 4a4.5 4.5 0 0 0 4.5 4.5c2.7 0 3.6-1.7 4-3.2.4-1.3 1.2-1.4 2.1-2.1 1.4-1.1 1.6-3.2.4-4.7" /><circle cx="10" cy="14" r="1.3" /></>,
  piano: <><rect x="3.5" y="5" width="17" height="14" rx="1.5" /><path d="M9.2 13v6M14.8 13v6" /><path d="M7.7 5v8h3V5zM13.3 5v8h3V5z" fill="currentColor" stroke="none" /></>,
  note: <><circle cx="7.5" cy="17.5" r="2.5" /><circle cx="16.5" cy="15.5" r="2.5" /><path d="M10 17.5V6.5l9-2v11" /></>,
  // เครื่องมือลายมือ
  thin: <path d="M4 15c4-8 6 4 9-2s4-5 7-3" strokeWidth="1.5" />,
  thick: <path d="M4 15c4-8 6 4 9-2s4-5 7-3" strokeWidth="4.5" />,
  text: <path d="M5 7V5h14v2M12 5v14M9.5 19h5" />,
  highlighter: <><path d="m9 13.5 7.5-9 4 3.3-7.5 9-4.5.7z" /><path d="M3.5 20.5h9" strokeWidth="3" /></>,
  eraser: <><path d="m8.5 19.5-4.3-4.3a1.5 1.5 0 0 1 0-2.1l8.4-8.4a1.5 1.5 0 0 1 2.1 0l4.6 4.6a1.5 1.5 0 0 1 0 2.1l-8.1 8.1z" /><path d="m8.7 8.7 6.6 6.6M8.5 19.5h11" /></>,
  undo: <path d="M8.5 5 4 9.5 8.5 14M4 9.5h10a5.5 5.5 0 0 1 0 11h-3" />,
  redo: <path d="M15.5 5 20 9.5 15.5 14M20 9.5H10a5.5 5.5 0 0 0 0 11h3" />,
  finger: <path d="M9 12.5V5.2a1.6 1.6 0 0 1 3.2 0v5.3l5.3 1a2.2 2.2 0 0 1 1.8 2.5l-.7 4.2a2.8 2.8 0 0 1-2.8 2.3h-3.6a3 3 0 0 1-2.4-1.2L5.5 14.6a1.5 1.5 0 0 1 2.3-1.9z" />,
}

export default function Icon({ name, className = 'size-5' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[name]}
    </svg>
  )
}
