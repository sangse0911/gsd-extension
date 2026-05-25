# Cài đặt gsd-extension locally

## Yêu cầu

- **gsd** >= 1.0.0 đã cài (`gsd --version`)
- **Node.js** >= 18
- **TypeScript** (dev dep, đã có trong package)

---

## Lần đầu cài đặt

### 1. Clone repo về thư mục user-packages của gsd

```bash
git clone <repo-url> ~/.gsd/user-packages/gsd-extension
```

Hoặc nếu đã có source:

```bash
cp -r /path/to/gsd-extension ~/.gsd/user-packages/gsd-extension
```

### 2. Cài dev dependencies

```bash
cd ~/.gsd/user-packages/gsd-extension
npm install
```

### 3. Build TypeScript

```bash
npm run build
```

Sau khi build, thư mục `dist/` sẽ có:
```
dist/
  index.js
  modules/
    auto-executor.js
    brainstorm-milestone.js
    park-milestone.js
    wsys-feature-queue.js
    ...
```

### 4. Đăng ký với gsd

```bash
gsd install ~/.gsd/user-packages/gsd-extension
```

Verify:
```bash
gsd list
# Output: User packages:
#   ../user-packages/gsd-extension
#     /root/.gsd/user-packages/gsd-extension
```

### 5. Chạy tests (optional)

```bash
npm test
# Expected: 142 pass, 0 fail
```

---

## Cập nhật sau khi sửa code

Sau mỗi lần thay đổi source:

```bash
cd ~/.gsd/user-packages/gsd-extension
npm run build
```

Không cần `gsd install` lại — gsd load trực tiếp từ `dist/` mỗi lần khởi động.

---

## Cách dùng

### Tab 1 — Auto executor

```bash
GSD_AUTO=1 gsd
```

- Tự pick feature `queued` (hoặc resume `running`) từ `FEATURE-QUEUE.md`
- Tạo git worktree riêng cho feature
- Inject `CONTEXT.md` vào session
- Resume từ task đầu tiên chưa có checkpoint `.done`

### Tab 2 / 3 — Brainstorm

```bash
gsd
```

Trong session, agent gọi tool `gsd2_brainstorm_start`:

```
> gsd2_brainstorm_start: "implement auth refresh token"
```

Flow tự động:
1. Scan codebase → assign milestone ID (M001, M002...)
2. Clarifying questions → approaches → design sections
3. Viết `BRAINSTORM.md` + `CONTEXT.md` vào `docs/WSYS-XXX/`
4. Confirm → `gsd2_queue_feature` push vào `FEATURE-QUEUE.md`

### Checkpoint flags

Mỗi task hoàn thành, agent gọi:
```
> gsd2_mark_task_done: { featureId: "WSYS-001", taskId: "T01" }
```

Flag file: `.gsd/worktrees/WSYS-001/tasks/T01.done`

Resume point:
```
> gsd2_get_resume_point: { featureId: "WSYS-001", tasks: ["T01","T02","T03"] }
```

### Park milestone

```
> gsd2_park_milestone: { milestoneId: "M001", reason: "blocked on API" }
```

Lưu vào `.gsd/parked-milestones.json` (persistent qua restart).

---

## Cấu trúc file quan trọng

```
~/.gsd/
  user-packages/
    gsd-extension/         ← source + dist
      src/
      dist/
      package.json
      extension-manifest.json
  projects/
    <project>/
      .gsd/
        FEATURE-QUEUE.md         ← queue features (shared giữa tabs)
        parked-milestones.json   ← park state
        worktrees/
          WSYS-001/
            tasks/
              T01.done           ← checkpoint flags
      docs/
        WSYS-001/
          M001-BRAINSTORM.md
          M001-CONTEXT.md
          FEATURE.md
```

---

## Troubleshoot

| Vấn đề | Giải pháp |
|--------|-----------|
| `gsd list` không thấy extension | Chạy lại `gsd install ~/.gsd/user-packages/gsd-extension` |
| Tool không tìm thấy | Rebuild: `npm run build` rồi restart gsd |
| `GSD_AUTO=1` không có feature nào | Kiểm tra `.gsd/FEATURE-QUEUE.md` có entry `queued` chưa |
| Lock timeout | Xóa file `.gsd/FEATURE-QUEUE.md.lock` nếu bị stale |
| Park không persist | Kiểm tra `.gsd/parked-milestones.json` tồn tại chưa |
