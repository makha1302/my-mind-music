-- ขั้นที่ 4: ห้องแต่งเพลงบนคลาวด์ (โปรเจกต์, คลิปที่ผูก, คอร์ด, เสียงร้อง + ที่เก็บไฟล์เสียงร้อง)
-- วิธีใช้: คัดลอกทั้งไฟล์ไปวางใน Supabase → SQL Editor แล้วกด Run (รันครั้งเดียวพอ)
-- ยังไม่รันก็ใช้แอปได้ ห้องแต่งเพลงจะเก็บในเครื่องอย่างเดียว ไม่ซิงก์ข้ามเครื่อง จนกว่าจะรัน
--
-- กติกาเหมือน 0001:
-- - id เป็น uuid ที่เครื่องสร้างมาเอง (สร้างตอนออฟไลน์ได้)
-- - user_id ฐานข้อมูลใส่ให้เองจากคนที่ล็อกอิน + RLS ให้เห็น/แก้ได้เฉพาะของตัวเอง
-- - updated_at เครื่องเป็นคนตั้ง ใช้ตัดสินว่าใครแก้ทีหลัง
-- ที่เพิ่มมา: deleted = ลบแบบซ่อน (เครื่องอื่นจะได้รู้ว่าถูกลบ ถ้าลบแถวทิ้งจริง เครื่องอื่นจะไม่รู้)

-- ---------------------------------------------------------------------------
-- ตาราง
-- ---------------------------------------------------------------------------

create table public.projects (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  key text, -- เช่น "A minor"
  bpm real, -- ความเร็วเพลง (null = ยังไม่ตั้ง)
  capo smallint not null default 0, -- capo ทั้งเพลง (คอร์ดแต่ละตัว override ได้)
  notes_text text not null default '', -- ช่องพิมพ์โน้ตสั้นๆ (ตอนใช้มือถือ/คอม)
  handwriting jsonb, -- ลายมือเนื้อเพลงเป็นเส้น (vector strokes)
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- คลิปจากห้องไอเดียที่ผูกกับเพลง (หลายต่อหลาย)
-- มี id ของตัวเอง (แทนที่จะใช้คู่ project_id + idea_clip_id เป็นคีย์) จะได้ซิงก์ด้วยวิธีเดียวกับทุกตาราง
create table public.project_ideas (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  idea_clip_id uuid not null references public.idea_clips (id) on delete cascade,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- คอร์ดในทางเดินคอร์ด: เก็บท่าจับจริง + โน้ต แยกกัน (วันหน้าเพิ่มเปียโนได้โดยไม่ต้องรื้อ)
create table public.chord_items (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  position real not null default 0, -- ลำดับที่เล่น
  instrument text not null default 'guitar',
  voicing jsonb not null, -- เช่น [-1,5,7,5,6,5] : -1 = X, 0 = สายเปิด
  notes jsonb not null, -- โน้ต MIDI ที่ได้จากท่าจับ (ไม่รวม capo)
  chosen_name text, -- ชื่อที่ผู้ใช้เลือก (null = ใช้ชื่ออันดับ 1)
  capo_override smallint, -- null = ใช้ capo ของเพลง
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- เสียงร้องที่อัดในหน้าโปรเจกต์ (ไม่ปนกับห้องไอเดีย)
create table public.project_vocals (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null,
  storage_path text, -- null = ไฟล์ยังไม่ขึ้น storage
  mime_type text not null,
  duration real not null default 0,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index projects_user_id_idx on public.projects (user_id);
create index project_ideas_user_id_idx on public.project_ideas (user_id);
create index project_ideas_project_id_idx on public.project_ideas (project_id);
create index project_ideas_idea_clip_id_idx on public.project_ideas (idea_clip_id);
create index chord_items_user_id_idx on public.chord_items (user_id);
create index chord_items_project_id_idx on public.chord_items (project_id);
create index project_vocals_user_id_idx on public.project_vocals (user_id);
create index project_vocals_project_id_idx on public.project_vocals (project_id);

-- ---------------------------------------------------------------------------
-- สิทธิ์: เฉพาะคนที่ล็อกอินแล้ว (authenticated) คนไม่ล็อกอิน (anon) แตะไม่ได้
-- ---------------------------------------------------------------------------

grant select, insert, update, delete on public.projects to authenticated;
grant select, insert, update, delete on public.project_ideas to authenticated;
grant select, insert, update, delete on public.chord_items to authenticated;
grant select, insert, update, delete on public.project_vocals to authenticated;

-- ---------------------------------------------------------------------------
-- RLS: แต่ละคนเห็นและแก้ได้เฉพาะแถวของตัวเอง
-- ---------------------------------------------------------------------------

alter table public.projects enable row level security;
alter table public.project_ideas enable row level security;
alter table public.chord_items enable row level security;
alter table public.project_vocals enable row level security;

create policy "own projects" on public.projects
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "own project ideas" on public.project_ideas
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "own chord items" on public.chord_items
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "own project vocals" on public.project_vocals
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Storage: bucket ส่วนตัวสำหรับเสียงร้อง ไฟล์อยู่ที่ {user_id}/{vocal_id}.{นามสกุล}
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('project-vocals', 'project-vocals', false, 52428800, array['audio/*']); -- ไฟล์ละไม่เกิน 50MB

create policy "own project vocal files: read" on storage.objects
  for select to authenticated
  using (bucket_id = 'project-vocals' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "own project vocal files: upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'project-vocals' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "own project vocal files: replace" on storage.objects
  for update to authenticated
  using (bucket_id = 'project-vocals' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'project-vocals' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "own project vocal files: delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'project-vocals' and (storage.foldername(name))[1] = (select auth.uid())::text);
