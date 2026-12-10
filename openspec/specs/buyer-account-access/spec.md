# buyer-account-access Specification

## Purpose
Giúp khách tìm đúng điểm vào, tiếp tục hành trình sau xác thực và xem đơn hoặc vé thuộc tài khoản đang dùng.

## Requirements

### Requirement: Điều hướng theo ngữ cảnh và vai trò

Header SHALL có bố cục nhất quán giữa các trang duyệt vé, với logo, tìm kiếm ba phần (Ở đâu · Khi nào · Tìm gì), hàng duyệt nhanh tới các chế độ xem danh mục, nút chuyển giao diện sáng/tối, chọn ngôn ngữ, Vé của tôi cho khách mua và menu tài khoản. Ở màn rộng, chọn ngôn ngữ SHALL nằm trực tiếp trên header; ở màn hẹp, nó SHALL nằm trong menu tài khoản. Menu SHALL chứa các mục phù hợp với tài khoản và thông báo chưa đọc của khách mua. Header gọn SHALL áp dụng cho các đường phòng chờ, chọn vé, thanh toán và kết quả, và giữ chọn ngôn ngữ cùng nút giao diện.

#### Scenario: Khách dùng menu trên điện thoại hoặc bàn phím

- **WHEN** khách mở menu, nhấn Escape hoặc chọn một đường dẫn
- **THEN** menu đóng đúng lúc và trả focus về nút mở khi đóng bằng Escape.

#### Scenario: Khách tìm qua header

- **WHEN** khách gửi từ khóa, địa điểm hoặc mốc ngày từ header
- **THEN** `/events` mở với `q`, `date`, `from` và `to` tương ứng và giữ các bộ lọc khác khi tìm ngay trên danh mục.

#### Scenario: Khách dùng hàng duyệt nhanh

- **WHEN** khách chọn một mục trong hàng duyệt nhanh như Đang mở bán hoặc Cuối tuần này
- **THEN** `/events` mở với bộ lọc tương ứng và mục đang xem được đánh dấu `aria-current`.

#### Scenario: Khách đổi ngôn ngữ từ header trên màn rộng

- **WHEN** khách trên màn rộng chọn ngôn ngữ khác ngay trên header
- **THEN** giao diện đổi ngôn ngữ mà không cần mở menu tài khoản và lựa chọn được ghi nhớ như hiện hành.

### Requirement: Xác thực giữ đích quay lại

Đăng nhập, đăng ký và khôi phục SHALL dùng các hành động được hỗ trợ. Luồng đăng ký qua đăng nhập SHALL giữ đích nội bộ do guard cung cấp. Các vai trò vẫn chịu kiểm tra quyền hiện hành.

#### Scenario: Khách tạo tài khoản khi đang mua vé

- **WHEN** khách từ một route được bảo vệ mở đăng nhập, chuyển sang đăng ký và sau đó đăng nhập
- **THEN** khách tiếp tục đúng đích nội bộ gồm query và fragment nếu có.

#### Scenario: Khôi phục và phản hồi lỗi

- **WHEN** khách gửi thông tin không hợp lệ hoặc một yêu cầu khôi phục
- **THEN** form hiển thị phản hồi có thể đọc và giữ các bảo vệ khôi phục đã có, gồm phản hồi gửi email nhất quán và hành động cho liên kết không dùng được.

### Requirement: Hồ sơ và lịch sử đơn tải độc lập

Tài khoản SHALL dùng dữ liệu của người đang đăng nhập, tải hồ sơ và đơn theo từng mục, và có phản hồi riêng cho tải, lỗi và trống. Thông tin có thể chỉnh gồm tên và số điện thoại theo API hiện hành.

#### Scenario: Một mục tải lỗi hoặc khách đổi tài khoản

- **WHEN** một mục không tải được hoặc người dùng đổi phiên
- **THEN** mục khác có thể sử dụng theo quyền của phiên hiện tại và dữ liệu phiên cũ không xuất hiện.

#### Scenario: Lưu hồ sơ lỗi rồi thử lại

- **WHEN** yêu cầu lưu thất bại
- **THEN** giao diện giữ phần đã nhập và báo lỗi. Nếu lưu thành công, hồ sơ và tên trên header phản ánh dữ liệu mới.

### Requirement: Tìm lại đúng đơn và tập trung việc mở vé

Lịch sử đơn SHALL giữ đường `/profile?tab=orders`, trình bày mã, sự kiện, ngày đặt, tổng, trạng thái và lọc nhóm trạng thái. Hành động SHALL dựa trên dữ liệu đơn và đưa khách tới checkout của đơn hoặc luồng kiểm tra hiện có. Vé của tôi SHALL là điểm mở QR dành cho khách mua.

#### Scenario: Đơn có thể tiếp tục hoặc đã thanh toán

- **WHEN** khách chọn xử lý đơn còn khả năng thanh toán hoặc xem vé từ đơn đã thanh toán
- **THEN** khách vào đúng checkout theo mã đơn hoặc vào Vé của tôi theo sự kiện khi xác định được.

#### Scenario: Đơn đóng hoặc trạng thái giao dịch chưa rõ

- **WHEN** đơn đã hết hạn, hoàn tiền, hủy hoặc chưa có xác nhận thanh toán
- **THEN** lịch sử hiển thị dữ liệu đã biết và không trình bày đơn đóng như một lần thanh toán mới đang khả dụng.

#### Scenario: Khách dùng đường cũ tới vé

- **WHEN** khách truy cập `/profile?tab=tickets`
- **THEN** web đưa khách tới Vé của tôi qua kiểm tra quyền hiện hành.

### Requirement: Giao diện sáng/tối được ghi nhớ

Trang khách mua và không gian làm việc SHALL dùng chung một lựa chọn giao diện sáng/tối. Lần đầu SHALL theo thiết lập màu của trình duyệt. Lựa chọn rõ ràng SHALL được ghi nhớ trên thiết bị và áp dụng cho cả hộp thoại và thông báo nổi.

#### Scenario: Khách chọn giao diện tối

- **WHEN** khách bấm nút chuyển sang giao diện tối trên header rồi tải lại trang hoặc mở không gian làm việc
- **THEN** trang vẫn dùng giao diện tối, nút có nhãn chuyển sang giao diện sáng, chữ và focus vẫn đạt độ tương phản đọc được.

#### Scenario: Bộ nhớ trình duyệt bị chặn

- **WHEN** trình duyệt không cho ghi bộ nhớ cục bộ
- **THEN** lựa chọn vẫn áp dụng trong phiên hiện tại và trang không báo lỗi.

### Requirement: Trang không tồn tại

URL không khớp đường nào SHALL hiện trang không tồn tại trong bố cục khách mua thay vì tự chuyển về trang chủ.

#### Scenario: Khách mở liên kết hỏng

- **WHEN** khách mở một đường dẫn không tồn tại
- **THEN** trang giữ nguyên URL, hiện tiêu đề không tìm thấy nhận focus, có tìm kiếm trên header và hành động về trang chủ theo vai trò cùng lối sang danh mục khi vai trò được duyệt danh mục.

### Requirement: Trung tâm tài khoản

Khách SHALL có \`/account\` với Hồ sơ, Đơn hàng, Bảo mật và Tùy chọn; \`/profile\` SHALL chuyển hướng tới mục tương ứng.

#### Scenario: Mở liên kết cũ

- **WHEN** khách mở /profile?tab=orders
- **THEN** khách được chuyển tới /account/orders

### Requirement: Chi tiết đơn và biên nhận

Mỗi đơn SHALL có trang chi tiết với dòng hàng, tổng tiền gồm mọi khoản phí, phương thức thanh toán, dòng thời gian trạng thái và biên nhận in được.

#### Scenario: Đơn đã thanh toán

- **WHEN** khách mở chi tiết đơn
- **THEN** dòng thời gian hiện các mốc tạo đơn, thanh toán và phát vé

### Requirement: Order shows payment method and paid time

Buyer order responses SHALL include the order currency, the payment provider once a payment attempt exists, and the paid time once paid. Order history and detail SHALL show them when present.

#### Scenario: Paid order

- **WHEN** a buyer opens a paid order
- **THEN** the page shows the payment method and the time of payment in the order's currency

#### Scenario: Older payload

- **WHEN** a response omits `currency`
- **THEN** the page treats it as VND and still renders
