# buyer-purchase-flow Specification

## Purpose
Giúp khách hiểu trạng thái mua, giữ đúng vé, thanh toán đúng đơn và tìm lại vé đã phát hành khi luồng bị gián đoạn.

## Requirements

### Requirement: Thông tin và hành động mua trên trang sự kiện

Trang sự kiện SHALL đưa tên, ngày giờ, địa điểm, giá và trạng thái mở bán vào phần mua vé. Hành động chính SHALL phản ánh trạng thái bán và quyền của người dùng.

#### Scenario: Khách xem sự kiện trước hoặc trong giờ bán

- **WHEN** khách xem sự kiện còn khả năng mở bán hoặc đang bán
- **THEN** trang cho biết mốc mở bán, trạng thái phòng chờ hoặc hành động vào luồng mua tương ứng
- **AND** khách có thể xem giá và tình trạng từng hạng vé khi dữ liệu có sẵn.

#### Scenario: Sự kiện hết vé, đã đóng bán hoặc bị hủy

- **WHEN** dữ liệu sự kiện đang hiển thị xác nhận hết vé, kết thúc bán hoặc bị hủy
- **THEN** trang cho biết lý do bằng chữ và chặn thao tác vào luồng mua.

#### Scenario: Catalog không còn cung cấp trang công khai

- **WHEN** Catalog trả về 404 cho URL sự kiện công khai
- **THEN** trang thông báo sự kiện không khả dụng và dẫn trở về danh sách sự kiện.

#### Scenario: Khách mua cần đăng nhập

- **WHEN** khách chưa đăng nhập chọn hành động mua hợp lệ rồi đăng nhập với tài khoản khách mua
- **THEN** khách tiếp tục luồng mua của đúng sự kiện qua điểm vào đã yêu cầu.

#### Scenario: Ban tổ chức xem trước sự kiện

- **WHEN** người dùng mở bản xem trước được cấp quyền
- **THEN** trang hiện trạng thái xem trước và các hành động mua không được kích hoạt.

### Requirement: Nhận biết trạng thái phòng chờ và hàng chờ

Trang chờ SHALL phân biệt trước giờ bán, đang xếp hàng, đang khôi phục kết nối, được cấp lượt và phiên kết thúc. Thông tin về lượt SHALL căn cứ vào trạng thái do hệ thống trả về.

#### Scenario: Từ phòng chờ sang hàng chờ

- **WHEN** sự kiện đến giờ mở bán và hệ thống chuyển khách vào hàng chờ
- **THEN** đồng hồ mở bán nhường chỗ cho trạng thái xếp hàng cùng vị trí hoặc số người phía trước khi có
- **AND** thời gian chờ được ghi rõ là ước tính khi có dữ liệu.

#### Scenario: Mất kết nối rồi được cấp lượt

- **WHEN** cập nhật thời gian thực bị gián đoạn và kết nối lại hoặc kiểm tra định kỳ nhận lượt hợp lệ
- **THEN** trang thông báo khi đang khôi phục và tự chuyển đúng sự kiện sang chọn vé khi có quyền hợp lệ.

#### Scenario: Hàng chờ hoặc lượt của khách đã kết thúc

- **WHEN** hệ thống báo khách đã rời hàng chờ hoặc phiên đã hết hạn
- **THEN** trang cho biết lượt không còn hiệu lực và hiển thị bước quay lại chi tiết sự kiện hoặc tham gia lại theo trạng thái bán hiện tại.

### Requirement: Chọn và giữ vé theo phân khu

Trang chọn vé SHALL cho khách thao tác bằng danh sách hạng vé và bằng sơ đồ khi có. Trang SHALL hiển thị giá, tồn kho, giới hạn áp dụng, số lượng đã giữ được xác nhận và tổng tạm tính với hành động tiếp tục.

#### Scenario: Sơ đồ và danh sách cùng hiện diện

- **WHEN** khách chọn phân khu hoặc hạng tương ứng trên một trong hai vùng
- **THEN** cả hai vùng phản ánh cùng lựa chọn
- **AND** khách vẫn có thể chọn và chỉnh số lượng từ danh sách khi sơ đồ không có hoặc tải lỗi.

#### Scenario: Tồn kho đổi hoặc giữ vé thất bại

- **WHEN** hạng vé vừa hết, chạm giới hạn hoặc yêu cầu thay đổi số lượng chưa được máy chủ xác nhận
- **THEN** giao diện cho biết hạng bị ảnh hưởng và chỉ tính số lượng đã được xác nhận
- **AND** khách vẫn thấy các hạng đã giữ còn hiệu lực.

#### Scenario: Khách đã giữ vé trên điện thoại

- **WHEN** khách đã giữ ít nhất một vé ở viewport 390 × 844 CSS px với cỡ chữ mặc định
- **THEN** số vé đã giữ, tổng tạm tính và thao tác tiếp tục nằm cùng một cụm trong vùng nhìn mà không che điều khiển danh sách.

#### Scenario: Hết phiên chọn vé hoặc truy cập trực tiếp

- **WHEN** khách hết phiên chọn vé hoặc vào trang chọn mà chưa có lượt hợp lệ
- **THEN** trang giải thích tình trạng và chuyển khách về bước chờ hoặc điểm vào phù hợp theo luồng hiện hành.

### Requirement: Tóm tắt đơn và hạn thanh toán

Checkout SHALL hiển thị sự kiện, số lượng và giá theo từng hạng, tổng của đơn khi đã tạo, hạn thanh toán từ đơn và hành động tương ứng với cổng được cấu hình. Hạn thanh toán SHALL phân biệt với hạn của phiên chọn vé.

#### Scenario: Khách chuẩn bị thanh toán trên điện thoại

- **WHEN** khách có đơn đang chờ thanh toán ở viewport 390 × 844 CSS px với cỡ chữ mặc định
- **THEN** một cụm điều khiển đặt tổng tiền và nút thanh toán cạnh nhau trong vùng nhìn khi nút sẵn sàng
- **AND** hạn thanh toán có một vị trí chính và phần tóm tắt chi tiết vẫn đọc được.

#### Scenario: Cổng chưa sẵn sàng hoặc đơn hết hạn

- **WHEN** cổng chưa tải được, cổng không khả dụng hoặc hạn thanh toán đã qua
- **THEN** checkout chặn khởi tạo thanh toán và giải thích hành động hợp lệ tiếp theo cho từng trạng thái.

### Requirement: Hiển thị kết quả và khôi phục đúng đơn

Checkout và màn kết quả SHALL dùng trạng thái xác minh từ máy chủ để chọn nội dung và hành động. Khôi phục SHALL theo cùng đơn hoặc khóa yêu cầu hiện hành và tuân theo chính sách một lần thử thanh toán mỗi đơn.

#### Scenario: Tải lại khi phản hồi tạo đơn bị mất

- **WHEN** khách tải lại hoặc mất phản hồi sau khi gửi yêu cầu tạo đơn
- **THEN** giao diện tìm lại đơn bằng luồng khôi phục hiện có và không tạo thêm đơn cho cùng lần mua.

#### Scenario: Cổng chuyển khách về trước khi máy chủ xác nhận

- **WHEN** khách quay về từ cổng và máy chủ vẫn đang xác minh giao dịch
- **THEN** màn kết quả hiển thị đang xác nhận và cho khách kiểm tra đơn hiện tại, không khởi tạo lần thử thanh toán mới.

#### Scenario: Đơn hết hạn trong lúc kết quả còn chưa rõ

- **WHEN** hạn thanh toán đã qua trong khi kết quả vẫn chưa được xác minh
- **THEN** màn kết quả phân biệt hạn thanh toán đã qua với tình trạng giao dịch đang được kiểm tra và chỉ đường tới lịch sử đơn.

#### Scenario: Máy chủ báo thanh toán thất bại hoặc đơn đã đóng

- **WHEN** máy chủ báo lần thử thất bại hoặc đơn ở trạng thái đã đóng có kết quả rõ ràng
- **THEN** giao diện hiển thị bước kiểm tra đơn, hủy đơn hoặc chọn vé lại theo hành động hiện được phép
- **AND** khách chỉ vào lượt mua mới khi luồng hiện có đã xử lý đơn cũ.

#### Scenario: Thanh toán được xác nhận

- **WHEN** máy chủ xác nhận đơn đã thanh toán
- **THEN** khách thấy tóm tắt đơn và có thể mở QR của vé đã phát hành trong Vé của tôi, kể cả khi quay lại sau tải lại.

#### Scenario: Khách vào thẳng trang xác nhận

- **WHEN** khách mở trực tiếp trang xác nhận mà thiếu đơn đã được xác minh
- **THEN** trang đưa đường tới lịch sử đơn và chỉ hiển thị xác nhận thành công khi có đơn đã thanh toán được xác minh.

#### Scenario: Tài khoản khác mở lại xác nhận trong lịch sử trình duyệt

- **WHEN** một khách mở lại trang xác nhận của đơn mà tài khoản hiện tại không được cấp quyền xem
- **THEN** trang giữ kín chi tiết đơn và cho khách mở lịch sử đơn của chính mình.

### Requirement: Điều khiển dễ dùng trong suốt luồng mua

Các màn trong luồng SHALL giữ nội dung và bước hiện tại dễ đọc bằng tiếng Việt và tiếng Anh. Nút chính, trạng thái và lỗi SHALL có nhãn rõ ràng, dùng được bằng bàn phím và cảm ứng.

#### Scenario: Khách thao tác ở màn hẹp hoặc zoom lớn

- **WHEN** khách dùng bàn phím, màn rộng 320 CSS px hoặc zoom trình duyệt 200%
- **THEN** nội dung luồng không tràn ngang, focus vẫn thấy được, và phần tóm tắt cố định nếu có không che điều khiển hoặc thông báo.

### Requirement: Tiến trình mua và đồng hồ giữ vé dùng chung

Các bước phòng chờ, chọn vé, thanh toán, kết quả và xác nhận SHALL hiện cùng một tiến trình bốn bước (Chọn ngày → Chọn vé → Thanh toán → Hoàn tất) với bước hiện tại được đánh dấu. Hạn chọn vé và hạn thanh toán SHALL dùng cùng một đồng hồ, hiển thị giờ khi thời gian còn từ một giờ trở lên, cảnh báo khi còn hai phút và chỉ thông báo cảnh báo một lần cho trình đọc màn hình.

#### Scenario: Khách đến bước thanh toán

- **WHEN** khách mở thanh toán cho một đơn đang chờ thanh toán
- **THEN** tiến trình ghi "Bước 3/4" với Thanh toán là bước hiện tại và đồng hồ hiện thời gian còn lại của đơn.

#### Scenario: Còn hai phút

- **WHEN** đồng hồ của bước hiện tại còn hai phút
- **THEN** đồng hồ chuyển sang trạng thái cảnh báo và trình đọc màn hình đọc cảnh báo đúng một lần, không đọc từng giây.

#### Scenario: Hết giờ

- **WHEN** đồng hồ về 0
- **THEN** đồng hồ hiện cùng nhãn hết giờ ở mọi bước, thông báo một lần, và trang vẫn đưa ra hành động tiếp theo hiện hành của bước đó.

#### Scenario: Phòng chờ mở bán sau hơn một giờ

- **WHEN** giờ mở bán còn hơn một giờ
- **THEN** đếm ngược hiển thị dạng giờ:phút:giây.

### Requirement: Giá trọn gói

Giá hiển thị cho khách SHALL là giá trọn gói. Tổng tiền ở chọn vé, thanh toán và xác nhận SHALL kèm câu "Giá đã gồm mọi khoản phí". Nơi chỉ có mức giá thấp nhất SHALL hiển thị "Từ ₫X". Giao diện SHALL không hiện bảng tách phí.

#### Scenario: Khách xem tổng tiền

- **WHEN** khách xem tổng tạm tính hoặc tổng đơn
- **THEN** số tiền được định dạng VND theo ngôn ngữ hiện tại và kèm câu giá đã gồm mọi khoản phí.

### Requirement: Kết quả đơn được xác định thống nhất

Khôi phục checkout, trang kết quả thanh toán và trang xác nhận SHALL xác định trạng thái đơn theo cùng một quy tắc từ đơn và trạng thái thanh toán do máy chủ trả về, và dùng cùng nội dung thông báo. Hành vi đã chấp nhận của từng trang SHALL được giữ nguyên.

#### Scenario: Cùng một đơn ở các trang khác nhau

- **WHEN** cùng một đơn được mở ở khôi phục checkout, kết quả thanh toán và xác nhận
- **THEN** cả ba trang đưa ra cùng kết luận đã thanh toán, đang xác minh, cần đối soát, hết hạn hoặc đã đóng, với cùng tiêu đề và hành động tương ứng.

#### Scenario: Chờ xác nhận thanh toán

- **WHEN** cổng chưa trả kết quả cuối cùng
- **THEN** trang kết quả kiểm tra lại định kỳ trong giới hạn số lần hiện hành rồi cho khách quay lại đơn hoặc mở lịch sử đơn.

### Requirement: Trang sự kiện cũ dùng cùng guard danh mục

`/concerts/:id` SHALL áp dụng cùng quy tắc vai trò với `/events/:eventId`.

#### Scenario: Nhân viên mở trang sự kiện cũ

- **WHEN** tài khoản không được duyệt danh mục mở `/concerts/:id`
- **THEN** trang chuyển tài khoản về trang chủ theo vai trò như với `/events/:eventId`.

### Requirement: Thanh toán rõ ràng và xử lý thanh toán thất bại

Trang thanh toán SHALL hiện thông tin nhận vé (email tài khoản, số điện thoại), phương thức thanh toán kèm ghi chú chuyển hướng, điều khoản mua vé khi hệ thống đã cấu hình đường dẫn điều khoản, và tóm tắt đơn có áp phích, sự kiện, ngày giờ, địa điểm, các dòng vé, một tổng tiền đã gồm mọi phí và mã đơn. Khi thanh toán thất bại, trang SHALL theo chính sách một lượt thanh toán mỗi đơn, không hiện điều khiển thử lại trên đơn đó, và việc hủy đơn SHALL cần xác nhận trong hộp thoại.

#### Scenario: Điều khoản được cấu hình

- **WHEN** khách bấm thanh toán mà chưa đồng ý điều khoản và hệ thống có đường dẫn điều khoản
- **THEN** trang báo cần đồng ý điều khoản và không tạo lượt thanh toán.

#### Scenario: Thanh toán thất bại còn hạn

- **WHEN** máy chủ xác nhận lượt thanh toán của đơn đã thất bại và đơn còn hạn thanh toán
- **THEN** trang nêu lý do, khóa phương thức và nút thanh toán, giải thích chính sách một lượt thanh toán mỗi đơn và đưa ra nút "Hủy đơn và chọn vé lại" cùng nút kiểm tra trạng thái đơn.

#### Scenario: Khách hủy đơn

- **WHEN** khách chọn hủy đơn đang giữ vé
- **THEN** hộp thoại xác nhận xuất hiện với tiêu điểm trong hộp thoại, và đơn chỉ bị hủy sau khi khách xác nhận.

### Requirement: Xử lý thanh toán và xác nhận đặt vé có thể mở lại

Trang `/payment/result` SHALL hiện màn hình toàn trang "Đang xác nhận thanh toán" với các bước nhận thanh toán, xác nhận đơn và phát hành vé, rồi chuyển tới xác nhận khi đơn đã thanh toán. Khi đơn cần rà soát hoặc chờ quá lâu, trang SHALL hiện mã đơn, liên hệ hỗ trợ và cho biết khách sẽ nhận email. Trang `/orders/:orderId/confirmation` SHALL tải đơn từ máy chủ theo mã đơn, chỉ xác nhận khi đơn đã thanh toán và hiện vé còn hiệu lực của đơn kèm mã QR.

#### Scenario: Khách mở liên kết xác nhận

- **WHEN** khách đã đăng nhập mở `/orders/:orderId/confirmation` của đơn đã thanh toán
- **THEN** trang hiện email nhận vé, các vé đã phát hành với mã QR, chỉ đường, tóm tắt đơn và bước tiếp theo mà không cần trạng thái điều hướng.

#### Scenario: Vé chưa phát hành xong

- **WHEN** đơn đã thanh toán nhưng chưa có vé sau vài lần kiểm tra
- **THEN** trang nói vé đang được phát hành, vé sẽ có trong Vé của tôi và khách sẽ nhận email.

#### Scenario: Đường dẫn xác nhận cũ

- **WHEN** khách mở `/booking-confirmation` kèm mã đơn trong trạng thái điều hướng
- **THEN** trang chuyển sang `/orders/:orderId/confirmation`.

### Requirement: Unified ticket selection

The buyer SHALL choose tickets on one page for both catalog models at `/events/:eventId/performances/:id/tickets` or, for a legacy concert, `/events/:id/tickets`. The earlier `/seats` routes SHALL redirect, and the waiting room SHALL navigate to the new route on admission.

#### Scenario: Old link

- **WHEN** a buyer opens `/concerts/:id/seats`
- **THEN** the browser lands on `/events/:id/tickets` and the queue admission is still required.

### Requirement: Accessible map and list

The page SHALL show a map beside an equivalent list on desktop and as Map and List tabs on mobile. Map sections SHALL be keyboard-focusable buttons with accessible names, show availability shading with a legend, support zoom and pan, and open their seats on click or Enter. Filters SHALL cover quantity, price range, ticket type and accessible seats, and the list SHALL sort by lowest price or best seats.

#### Scenario: Keyboard only

- **WHEN** a buyer tabs to a section and presses Enter
- **THEN** its seats or quantity stepper open and every action is also available from the list.

### Requirement: Hold summary and expiry

The summary SHALL list held items with section, row, seat, ticket type and price, an all-in total and a hold timer that warns two minutes before expiry. On expiry the buyer SHALL return to the waiting room with a message. Leaving SHALL release the hold.

#### Scenario: Hold expires

- **WHEN** the hold timer reaches zero
- **THEN** the buyer is sent to the waiting room and told the hold expired.

### Requirement: Readable hold errors

Quota, sold-out, version-conflict and rate-limit responses SHALL be shown as translated messages with a next action, never as raw server text.

#### Scenario: Version conflict

- **WHEN** the server answers 409 to a hold change
- **THEN** availability is refreshed and the buyer is told the seats changed.

### Requirement: Informative waiting room

The waiting room SHALL show the event, people ahead with a progress bar, an estimated wait range, the last update time, one-tab guidance, a pre-sale checklist and the room and queue counts. It SHALL warn about a second tab and offer opt-in sound and browser notification on admission.

#### Scenario: Second tab

- **WHEN** the same show is open in another tab
- **THEN** the waiting room warns that only one tab per show should stay open.
