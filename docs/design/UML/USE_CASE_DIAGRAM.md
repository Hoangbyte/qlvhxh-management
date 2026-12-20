# Use Case Diagram — QLVHXH

Các hình bo tròn biểu diễn use case. Tác nhân nằm ngoài khung hệ thống. Đường nối biểu diễn sự tham gia vào use case. Quyền thực hiện cụ thể phụ thuộc vai trò, đối tượng được giao, lĩnh vực và ủy quyền còn hiệu lực. Tác nhân Văn thư trong bản nghiệm thu là chuyên viên Nội vụ (`CV_NV`).

## Công việc cá nhân và văn bản

```mermaid
flowchart LR
    User["«actor»<br/>Người dùng"]
    Writer["«actor»<br/>Người có quyền soạn"]
    Reviewer["«actor»<br/>Lãnh đạo có thẩm quyền"]
    Clerk["«actor»<br/>Văn thư · CV Nội vụ"]

    subgraph System["Hệ thống QLVHXH"]
        Login(["Đăng nhập, đăng xuất và đổi vai trò"])
        Today(["Xem Hôm nay và thông báo"])
        MyWork(["Xem, cập nhật Việc của tôi"])
        Handling(["Xử lý hồ sơ được giao"])
        Search(["Tra cứu và xem tệp theo quyền"])
        Draft(["Tạo và sửa dự thảo"])
        Submit(["Trình ký dự thảo"])
        Queue(["Xem hồ sơ chờ ký"])
        Review(["Duyệt, trả lại hoặc chuyển tiếp"])
        Direct(["Chỉ đạo văn bản trong phạm vi"])
        Incoming(["Tiếp nhận và vào sổ văn bản đến"])
        Issue(["Cấp số và phát hành văn bản đi"])
    end

    User --- Login
    User --- Today
    User --- MyWork
    User --- Handling
    User --- Search
    Writer --- Draft
    Writer --- Submit
    Reviewer --- Queue
    Reviewer --- Review
    Reviewer --- Direct
    Clerk --- Incoming
    Clerk --- Issue
```

| Nhóm | Điều kiện nghiệp vụ | Truy vết |
|---|---|---|
| Phiên và công việc cá nhân | Đổi vai trò trong danh sách đã cấp. Chọn nhanh tài khoản cần chế độ demo. Hồ sơ và nhiệm vụ hiển thị trong phạm vi người dùng. | US-01–US-08 |
| Văn bản và tệp | Người dùng tra cứu trong phạm vi quyền. Tải tệp còn phụ thuộc quyền trên văn bản và mức độ mật. | US-10–US-13 |
| Trình ký và phát hành | Người soạn trình cho người có thẩm quyền. Phó Trưởng phòng duyệt thay khi có ủy quyền phù hợp. Văn thư cấp số và phát hành qua quy trình nghiệp vụ. | US-14–US-17, US-20 |

## Điều hành và quản trị

```mermaid
flowchart LR
    Staff["«actor»<br/>Người được giao việc"]
    Leader["«actor»<br/>Lãnh đạo có thẩm quyền"]
    Head["«actor»<br/>Trưởng phòng"]
    Invitee["«actor»<br/>Thành viên cuộc họp"]
    User["«actor»<br/>Người dùng đã đăng nhập"]

    subgraph System["Hệ thống QLVHXH"]
        AskExtension(["Đề xuất gia hạn"])
        DecideExtension(["Quyết định gia hạn"])
        Tracking(["Theo dõi và giao hoặc chuyển việc"])
        BriefView(["Xem báo cáo giao ban"])
        BriefSave(["Lưu và chốt báo cáo giao ban"])
        Schedule(["Lập và sửa lịch họp"])
        Attend(["Xem lịch và phản hồi tham dự"])
        QuickAsk(["Hỏi tình hình theo quyền"])
        Admin(["Quản lý tài khoản"])
    end

    Staff --- AskExtension
    Leader --- DecideExtension
    Leader --- Tracking
    Leader --- BriefView
    Head --- BriefSave
    Head --- Admin
    Leader ---|"Trưởng hoặc Phó Trưởng phòng"| Schedule
    Invitee --- Attend
    User --- QuickAsk
```

- Chuyên viên theo dõi nhiệm vụ của mình qua **Việc của tôi**. Thao tác giao hoặc chuyển việc thuộc lãnh đạo có quyền trong phạm vi phụ trách.
- Phó Chủ tịch và Phó Trưởng phòng có quyền xem giao ban theo phạm vi. Trưởng phòng lưu và chốt báo cáo. Chuyên viên xem lịch họp liên quan đến mình.
- Quản lý tài khoản là chức năng bổ sung sau Sprint 3. Hỏi tình hình trả dữ liệu theo phạm vi truy cập của vai trò đang hoạt động.

Đối chiếu [User Stories](../../planning/user-stories.md), [ma trận văn bản](../../DAC_TA_VAN_BAN_VA_PHAN_QUYEN.md), [bàn giao Sprint 3](../../SPRINT3_BAN_GIAO.md), [phần bổ sung](../../BO_SUNG_TINH_NANG.md) và [dữ liệu quyền mặc định](../../../database/03_seed_data.sql).
