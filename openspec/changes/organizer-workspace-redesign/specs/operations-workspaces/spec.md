## MODIFIED Requirements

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
