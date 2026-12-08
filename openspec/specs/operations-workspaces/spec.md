# operations-workspaces Specification

## Purpose
Giúp nhân sự TicketBox điều hành concert của nền tảng và nhà tổ chức chuẩn bị, vận hành concert của tổ chức mình trong các workspace có phạm vi rõ ràng.

## Requirements

### Requirement: Two-level Concert navigation

Workspace Admin SHALL dùng thanh điều hướng của shell chung. Workspace Organizer SHALL dùng cùng shell với các mục Dashboard, Sự kiện, Đơn hàng, Hoàn tiền và Báo cáo, và mục Thành viên, Cài đặt trong menu Thêm. Khi mở một concert, các bước và bộ chọn suất diễn SHALL nằm trong chính trang concert; hệ thống SHALL NOT hiển thị sidebar cấp hai.

#### Scenario: Admin opens Concert from the platform dashboard
- **GIVEN** một tài khoản Admin có quyền điều hành và chưa tham gia tổ chức nào
- **WHEN** Admin mở mục Sự kiện
- **THEN** thanh điều hướng chung vẫn hiện, với các đích Tất cả concert, Duyệt sự kiện và Vận hành suất diễn
- **AND** mỗi đích mở trang trong `/admin` và dùng phạm vi nền tảng.

#### Scenario: Organizer opens Concert
- **GIVEN** tổ chức đang chọn cấp quyền `EVENTS`
- **WHEN** Organizer mở mục Sự kiện
- **THEN** danh sách concert và nút tạo concert của tổ chức đó hiện ra
- **AND** khi mở concert, người dùng chuyển giữa các bước thông tin, lịch và địa điểm, vé và sơ đồ, duyệt và khách mời ngay trong trang mà vẫn thấy concert và suất đang chọn.

#### Scenario: User opens a concert-specific tool
- **WHEN** người dùng đã chọn concert hoặc suất có dữ liệu cho công cụ
- **THEN** các đích như hạng vé, khách mời, báo cáo theo concert và trạng thái duyệt được mở từ ngữ cảnh đó
- **AND** việc chuyển bước giữ lựa chọn concert và suất khi hợp lệ, đồng thời không thêm sidebar nào.

#### Scenario: User has no event access
- **GIVEN** thành viên của tổ chức chỉ có `FINANCE` và thiếu `EVENTS`
- **WHEN** thành viên mở workspace hoặc truy cập trực tiếp đường dẫn Concert
- **THEN** mục Sự kiện được ẩn và URL không hiển thị dữ liệu Concert bị hạn chế
- **AND** trạng thái quyền nêu rõ cần quyền `EVENTS`, ai có thể cấp và có lối về dashboard hoặc Báo cáo tài chính được phép.

### Requirement: Concert navigation works across widths and input methods

Điều hướng SHALL có thao tác bàn phím, trạng thái hiện tại rõ ràng và cách mở hoặc thu gọn phù hợp với kích thước màn hình.

#### Scenario: User operates both levels with the keyboard
- **WHEN** người dùng đến thanh điều hướng hoặc menu Thêm bằng bàn phím và nhấn Enter hoặc Space
- **THEN** trạng thái mở được công bố, mục con truy cập được theo thứ tự và đích hiện tại có chỉ báo nhìn thấy được
- **AND** khi menu đóng, các mục ẩn rời thứ tự focus và focus vẫn nằm ở điểm điều khiển có thể tiếp tục thao tác.

#### Scenario: User works in a narrow viewport
- **WHEN** người dùng mở workspace trên điện thoại, máy tính bảng hẹp hoặc ở mức zoom làm giảm vùng nội dung
- **THEN** một ngăn điều hướng liệt kê các mục chính rồi nhóm Thêm, có nút mở hoặc đóng rõ ràng
- **AND** khi đóng ngăn, focus trở về nút mở hoặc đến tiêu đề trang vừa chọn
- **AND** thao tác và chỉ báo focus vẫn đọc được ở giao diện sáng và tối, không cuộn ngang cả trang.

### Requirement: Concert routes preserve workspace and context

Các URL và lối vào hiện có SHALL tiếp tục mở bản ghi được phép trong workspace của vai trò tương ứng.

#### Scenario: User follows a saved concert URL
- **WHEN** người dùng mở, tải lại hoặc quay lại qua lịch sử trên đường dẫn chi tiết, vé, khách mời, xem trước hoặc duyệt đã lưu
- **THEN** ứng dụng mở đích được phép, đồng bộ hai cấp điều hướng với URL và giữ tham số concert, suất, tab hoặc đường trở về đang có tác dụng
- **AND** đường dẫn Admin tiếp tục nằm trong `/admin`.

#### Scenario: Organizer changes the working organization
- **WHEN** Organizer chuyển tổ chức khi đang mở chi tiết hoặc truy cập một concert thuộc tổ chức khác
- **THEN** giao diện bỏ ngữ cảnh cũ và điều hướng về một đích được phép hoặc hiển thị trạng thái truy cập phù hợp
- **AND** dữ liệu và hành động của tổ chức trước không xuất hiện trong tổ chức mới.

### Requirement: Consistent organizer concert creation

Organizers SHALL create and manage every event through the native event workspace. Legacy concerts SHALL remain visible to organizers as read-only records.

#### Scenario: Organizer starts or resumes concert preparation

- **WHEN** an organizer with `EVENTS` chooses Create concert from the dashboard or the Concert sidebar
- **THEN** both open the guided flow (details, dates and venue, tickets and map, review) in the selected organization
- **AND** after saving and reopening a draft, the organizer sees what was saved and the next step.

#### Scenario: Organizer opens an existing legacy concert

- **WHEN** an organizer opens a legacy concert from the directory or a saved `/organizer/concerts` URL
- **THEN** the native workspace shows a read-only summary with schedule, venue, ticket types, publication state, guests, orders and reports
- **AND** the organizer cannot change its details, ticket types or bio, and sees how to ask TicketBox support for a change.

#### Scenario: Organizer calls a legacy write endpoint

- **WHEN** an organizer creates a legacy concert or changes a legacy concert, its ticket types, poster, category or bio through the API
- **THEN** the request is refused with a read-only message and nothing changes, while platform operators keep their existing legacy tools.

#### Scenario: Admin assists an organization with a concert

- **WHEN** an Admin with the assisted-creation permission creates an event
- **THEN** the Admin can choose the owning organization explicitly and sees the owner after saving
- **AND** the existing actor, review and release records still apply.

### Requirement: Organizer event directory

The organizer event directory SHALL let organizers find events by name and lifecycle status and show each event's current state at a glance.

#### Scenario: Filter by status

- **WHEN** the organizer filters by Draft, In review, Changes requested, Scheduled, On sale, Sold out, Past or Cancelled
- **THEN** the list shows every event of the organization with at least one performance in that status, and the total count matches the filter.

#### Scenario: Read an event row

- **WHEN** the directory lists an event
- **THEN** the row shows the poster, title, the most urgent performance status, the next date, the number of performances, a badge when a content change is in review, and actions to open, preview and view its report.

### Requirement: Delete draft events and performances

Organizers with `EVENTS` SHALL be able to delete a draft performance, or an event whose performances are all drafts, when nothing about it is under review, scheduled or released. A draft whose last review was held, rejected or returned for changes was never released and has nothing active, so it can be deleted.

#### Scenario: Delete a draft performance

- **WHEN** the organizer confirms deletion of a draft performance that was never released and whose last review, if any, was held, rejected or returned for changes
- **THEN** the performance and its draft map and tickets are removed, the event remains, map backgrounds only that performance used are removed, and backgrounds or templates still used elsewhere are kept.

#### Scenario: Deletion is not allowed

- **WHEN** the performance or any performance of the event is in review, scheduled, released, legacy-linked, or the caller's version is stale
- **THEN** nothing is deleted and the organizer sees why and what to do instead.

### Requirement: No legacy concert screens for admins

The admin workspace SHALL NOT offer legacy one-date concert creation or editing. Old legacy admin URLs SHALL redirect to the admin event directory, and legacy-linked events SHALL open in the admin event workspace like native events.

#### Scenario: Saved legacy link

- **WHEN** an admin opens `/admin/concerts/{id}`, `/admin/ticket-types`, `/admin/guests` or `/admin/artist-bio`
- **THEN** they land on `/admin/events`.

#### Scenario: Legacy write call

- **WHEN** any client calls a removed legacy concert write endpoint
- **THEN** the request fails as not found or method not allowed and no data changes.
