# QUY ƯỚC LÀM VIỆC VỚI GIT – DỰ ÁN QLVHXH

Quy ước này áp dụng Release Flow của học phần IT3180 (bài thực hành C5.4) cho dự án nhóm.
Nguyên tắc chung: **mọi thay đổi vào `develop` và `main` đều đi qua Pull Request có người review và CI xanh.**

## 1. Các nhánh

| Nhánh | Tạo từ | Merge vào | Mục đích |
|---|---|---|---|
| `main` | – | – | Bản ổn định đã phát hành, mỗi lần cập nhật gắn tag `vX.Y.Z`. Cấm push trực tiếp. |
| `develop` | `main` | `main` (qua PR cuối sprint) | Nhánh tích hợp của cả nhóm. Cấm push trực tiếp. |
| `feat/<WBS>-<tên>` | `develop` | `develop` | Tính năng theo mã WBS, ví dụ `feat/3.2-tong-hop-giao-ban`. |
| `fix/<WBS>-<tên>` | `develop` hoặc nhánh `feat/*` | nhánh đã tạo ra nó | Sửa lỗi khi đang phát triển, ví dụ `fix/2.4.2-regression-tests`. |
| `refactor/<tên>` | `develop` | `develop` | Tái cấu trúc, không đổi hành vi. |
| `test/<WBS>-<tên>` | `develop` | `develop` | Bổ sung kiểm thử. |
| `docs/<tên>`, `topic/<tên>` | `develop` | `develop` | Tài liệu, cấu hình, quy trình (ví dụ `topic/chuan-hoa-quy-trinh-git`). |
| `release/<phiên-bản>` | `develop` | không merge ngược | Đóng băng bản nộp/demo, ví dụ `release/1.0`. |
| `hotfix/<tên>` | `release/*` hoặc `main` | `release/*` và `main`/`develop` (cherry-pick `-x`) | Sửa lỗi trên bản đã phát hành. |

Quy tắc:

1. **Một nhánh, một mục đích.** Tên nhánh không dấu, chữ thường, nối bằng `-`.
2. **Luôn tạo nhánh từ `develop` mới nhất**, không tạo từ `main` cũ hay từ nhánh của người khác (trừ `fix/*` cho nhánh đó).
3. **Nhánh sống ngắn.** Mở PR sớm, merge sớm để tránh xung đột hàng loạt.
4. **Merge xong là xong.** Nhánh đã merge sẽ bị xóa; việc mới thì tạo nhánh mới, không làm tiếp trên nhánh cũ.
5. **Chỉ viết lại lịch sử (`amend`, `rebase`, `reset`) trên commit chưa push.** Đã push lên `develop`/`main` thì dùng `git revert` qua PR. Không `push --force` lên nhánh chung.
6. **Không sửa trực tiếp file trên giao diện web GitHub vào `develop`/`main`.**

## 2. Quy trình mỗi task

```bash
# 1. Cập nhật develop
git switch develop
git pull origin develop

# 2. Tạo nhánh
git switch -c feat/3.2-tong-hop-giao-ban

# 3. Làm, chạy test, commit theo quy ước ở mục 3
cd backend && npm test && cd ..
git add <các file liên quan>          # tránh "git add ." khi chưa xem git status
git commit -m "feat(3.2): them API tong hop giao ban theo linh vuc"

# 4. Trước khi gửi PR: đồng bộ develop mới nhất và chạy lại test
git fetch origin
git merge origin/develop
git push -u origin feat/3.2-tong-hop-giao-ban
```

5. Lên GitHub tạo **Pull Request vào `develop`**. Mô tả PR tự điền theo template (`.github/pull_request_template.md`): mục đích, thay đổi, cách kiểm thử, checklist.
6. Gán **ít nhất 1 reviewer** (không phải tác giả). Reviewer đọc tab *Files changed*, để lại nhận xét, chọn **Request changes** hoặc **Approve**.
7. Chỉ merge khi: đã có 1 Approve, CI (`backend-unit`, `frontend-build`) xanh, không còn conversation chưa giải quyết. Kiểu merge mặc định: **Create a merge commit**.
8. Sau khi merge: xóa nhánh trên GitHub (bật sẵn *Automatically delete head branches*) và ở máy:
   ```bash
   git switch develop && git pull
   git branch -d feat/3.2-tong-hop-giao-ban
   git fetch --prune
   ```

## 3. Quy ước commit message

Kết hợp **Conventional Commits** với mã WBS của kế hoạch:

```
<type>(<WBS>): <mô tả ngắn, thể mệnh lệnh, không dấu hoặc có dấu, ≤ 72 ký tự>

<thân: giải thích VÌ SAO thay đổi, mỗi dòng ≤ 72 ký tự (không bắt buộc)>

<chân: Fixes #12 / Refs #12>
```

| type | Khi nào | Ví dụ |
|---|---|---|
| `feat` | Thêm tính năng | `feat(3.3): them API lap lich hop va moi thanh phan` |
| `fix` | Sửa lỗi | `fix(1.2.1): khoa tai khoan nguyen tu khi dang nhap song song` |
| `refactor` | Tái cấu trúc | `refactor(2.2.2): goi sp_create_draft thay cho SQL viet tay` |
| `test` | Thêm/sửa test | `test(2.4.1): them kiem thu API that luong van ban di` |
| `docs` | Tài liệu | `docs: cap nhat thu tu chay file SQL 13-18 trong README` |
| `chore` | Việc vặt, cấu hình, phiên bản | `chore: bump version to 1.0.1` |
| `ci` | CI/CD | `ci: chay unit test backend va build frontend cho moi PR` |

Ví dụ **không đạt** (đã gặp trong lịch sử repo): `Update project code`, `Big Update`, `Update Sprint 3 v2`, `Fixxing sprint 2 v1` — không cho biết thay đổi gì, ở đâu, vì sao.

Một commit chỉ chứa một thay đổi có nghĩa. Không gộp tính năng + sửa lỗi + đổi định dạng vào một commit.

## 4. Issue và truy vết

- Mỗi lỗi phát hiện khi kiểm thử → mở **Issue** (mẫu *Báo lỗi*), gắn nhãn `bug`.
- Nhánh sửa: `fix/<WBS>-<mô-tả>`. Commit đầu tiên nên là test tái hiện lỗi (`test: ...`), sau đó mới là bản sửa (`fix: ...`).
- Commit/PR sửa lỗi ghi `Fixes #<số>` để Issue tự đóng khi merge vào `develop`/`main`.

## 5. Phát hành cuối sprint

1. Hoàn tất các PR của sprint vào `develop`, CI xanh.
2. Cập nhật `CHANGELOG.md`: chuyển mục `[Unreleased]` thành `[X.Y.Z] - YYYY-MM-DD`.
3. Mở PR **`develop` → `main`**, có review, merge.
4. Gắn **annotated tag** trên commit merge của `main` và đẩy lên:
   ```bash
   git switch main && git pull
   git tag -a v1.0.0 -m "QLVHXH 1.0.0 - ban nop cuoi ky"
   git push origin v1.0.0          # tag KHÔNG tự đi theo git push
   ```
5. GitHub → *Releases* → *Draft a new release* → chọn tag có sẵn → dán mục CHANGELOG → *Publish*.
6. Tag đã đẩy lên thì **không xóa, không di chuyển**. Sửa lỗi sau phát hành → `hotfix/*` và tăng PATCH (`v1.0.1`).

Đánh số phiên bản theo **SemVer** `MAJOR.MINOR.PATCH`: `0.y.z` cho các sprint trong quá trình phát triển, `1.0.0` cho bản nộp cuối kỳ.

## 6. Cấu hình bảo vệ nhánh (chủ repo thực hiện)

*Settings → Branches → Add rule* cho `main` và `develop`:

- Require a pull request before merging → Require approvals: **1**
- Dismiss stale pull request approvals when new commits are pushed
- Require status checks to pass → chọn `backend-unit`, `frontend-build`
- Do not allow bypassing the above settings

*Settings → General → Pull Requests*: bật **Automatically delete head branches**.

## 7. Danh tính tác giả

Mỗi thành viên đặt email Git **trùng với email đã gắn với tài khoản GitHub** (hoặc email noreply trong *GitHub → Settings → Emails*), nếu không commit sẽ không hiện trên trang cá nhân và bị tính thành người khác:

```bash
git config --global user.name  "Ho Ten"
git config --global user.email "email-da-gan-voi-github@..."
```

Các danh tính cũ đã được gộp trong file `.mailmap` ở gốc repo, nên `git shortlog -sne` hiển thị đúng 8 thành viên.
