## Mục đích
<!-- Mã WBS (ví dụ 3.2) và Issue liên quan. Dùng "Fixes #12" để Issue tự đóng khi merge. -->
- WBS:
- Issue:

## Thay đổi
<!-- Liệt kê ngắn các thay đổi chính: CSDL / backend / frontend / tài liệu. -->
-

## Cách kiểm thử
<!-- Lệnh đã chạy và kết quả. Nếu có file SQL mới: ghi thứ tự chạy. -->
- [ ] `cd backend && npm test`
- [ ] `cd frontend && npm run build`
- [ ] Đã thử trên giao diện (vai trò: ...)

## Checklist
- [ ] Nhánh tạo từ `develop` mới nhất, đã merge lại `develop` trước khi gửi PR
- [ ] Commit message theo quy ước `type(WBS): mô tả` (xem `docs/GIT_WORKFLOW.md`)
- [ ] Không commit `.env`, `node_modules/`, `dist/`, mật khẩu
- [ ] Đã cập nhật `CHANGELOG.md` mục `[Unreleased]` và tài liệu liên quan
- [ ] Đã gán ít nhất 1 người review
