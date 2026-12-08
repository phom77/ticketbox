# buyer-discovery Specification

## Purpose
Giúp khách tìm sự kiện phù hợp, biết tình trạng bán và quay lại danh sách đã lọc sau khi xem chi tiết.

## Requirements

### Requirement: Trang chủ dẫn tới sự kiện và danh sách

Trang chủ SHALL có hero với tìm kiếm ba phần dùng chung, các lối tắt (Tối nay, Cuối tuần này, Tháng này, cùng thành phố và thể loại đang có sự kiện), mosaic nổi bật gồm một sự kiện lớn và tối đa bốn sự kiện đang mở bán có poster, và các hàng "Diễn ra trong tuần này" (nhãn Hôm nay/Ngày mai), "Đang mở bán" và "Sắp mở bán" với lối sang `/events`. Mỗi hàng ngang SHALL cuộn được bằng cảm ứng, bàn phím và nút trước/sau. Thẻ SHALL có khối ngày giờ, tên, địa điểm · thành phố, "Từ ₫X" khi có giá, "N ngày diễn" khi có nhiều suất, nhãn tình trạng bán và hành động mở chi tiết.

#### Scenario: Sự kiện công khai có giờ bán trong tương lai

- **WHEN** Catalog công khai một sự kiện có giờ mở bán chưa đến
- **THEN** danh sách hiển thị sắp mở bán theo quy tắc của trang chi tiết và thẻ mở đúng sự kiện.

#### Scenario: Sự kiện nhiều ngày diễn

- **WHEN** một sự kiện có nhiều suất công khai
- **THEN** thẻ chỉ xuất hiện một lần, hiện "N ngày diễn" và giá thấp nhất trong các suất đó.

#### Scenario: Khách cuộn hàng sự kiện

- **WHEN** khách dùng phím mũi tên khi hàng đang focus hoặc bấm nút sau
- **THEN** hàng cuộn sang các thẻ tiếp theo và nút bị vô hiệu ở hai đầu.

### Requirement: Tìm kiếm và bộ lọc có thể quay lại

Danh sách SHALL cho khách tìm tên sự kiện, tên bản dịch và địa điểm bằng từ khóa có dấu hoặc không dấu, lọc theo thành phố, thể loại, khoảng giá thấp nhất, ngày diễn bằng mốc có sẵn hoặc khoảng ngày tùy chọn, lọc theo tình trạng bán và sắp xếp theo ngày diễn hoặc mốc mở bán, với bộ lọc do Catalog áp dụng trước khi phân trang. Thanh lọc SHALL dính khi cuộn và mở thành sheet dưới màn hình dưới 760px. Tiêu đề SHALL nêu "N kết quả cho '…'" khi có từ khóa, và khách SHALL chuyển được giữa dạng lưới và danh sách. URL SHALL biểu diễn các lựa chọn đã áp dụng và số trang đã tải (`page`). Đổi bộ lọc SHALL không dựng lại trang và đưa danh sách về trang đầu.

#### Scenario: Mở liên kết tìm kiếm cũ

- **WHEN** khách truy cập `/` với lựa chọn tìm kiếm hoặc bộ lọc hợp lệ
- **THEN** trang danh mục mở với cùng lựa chọn đã áp dụng.

#### Scenario: Áp dụng và gỡ lọc trên điện thoại

- **WHEN** khách mở bộ lọc, chọn thành phố, ngày hoặc tình trạng
- **THEN** danh sách hiện các mục khớp ngay, thể hiện bộ lọc đã chọn và có cách gỡ từng điều kiện hoặc xóa tất cả.

#### Scenario: Mở chi tiết rồi quay lại

- **WHEN** khách mở một thẻ rồi bấm Back, tải lại hoặc chia sẻ URL kết quả
- **THEN** danh sách khôi phục từ khóa, lựa chọn đã áp dụng và số trang đã tải. Back trở lại vùng kết quả khách đã xem.

#### Scenario: Kết quả khớp một suất của sự kiện nhiều suất

- **WHEN** khách mở thẻ của một sự kiện có nhiều suất
- **THEN** trang chi tiết chỉ rõ suất được hiển thị trên thẻ và vẫn cho khách xem các suất còn lại.

#### Scenario: Lọc theo thành phố và giá

- **WHEN** khách chọn một thành phố và khoảng giá
- **THEN** chỉ các sự kiện có địa điểm ở thành phố đó và giá thấp nhất trong khoảng giá được trả về, và tổng số phản ánh đúng bộ lọc.

### Requirement: Phân trang trung thực và có thể thử lại

Danh sách SHALL lọc toàn bộ sự kiện công khai và đếm theo sự kiện trước khi phân trang. Mỗi thẻ SHALL dùng một suất đáp ứng đồng thời từ khóa, ngày và trạng thái đã chọn. Danh sách SHALL phân biệt tổng số kết quả, không có kết quả và lỗi yêu cầu.

#### Scenario: Chỉ có mục khớp ngoài trang đầu chưa lọc

- **WHEN** sự kiện khớp nằm ngoài trang đầu của danh mục chưa lọc
- **THEN** kết quả đã lọc vẫn tìm được sự kiện và số đếm phản ánh toàn danh mục.

#### Scenario: Tải thêm thất bại

- **WHEN** một trang tiếp theo lỗi
- **THEN** các mục đã tải vẫn dùng được và khách có thao tác thử lại trang đó.

### Requirement: Category browsing shows categorised events

The header category links SHALL list public events whose category matches, and cards and event detail SHALL show the translated category name.

#### Scenario: Buyer opens Concerts

- **WHEN** a buyer selects Concerts in the header
- **THEN** the catalogue lists events with the category `concerts` and shows the Concerts chip in the selected language

### Requirement: Gợi ý và tìm kiếm gần đây trong header

Ô Tìm gì SHALL gợi ý sự kiện và địa điểm khớp từ kết quả tìm kiếm khám phá hiện có sau khi khách nhập ít nhất hai ký tự. Khi ô trống, ô SHALL đưa ra tối đa năm lượt tìm gần đây lưu trên thiết bị và cho phép xóa. Danh sách gợi ý SHALL dùng được bằng bàn phím và trình đọc màn hình.

#### Scenario: Khách chọn một gợi ý bằng bàn phím

- **WHEN** khách nhập từ khóa, dùng phím mũi tên để chọn một sự kiện gợi ý và nhấn Enter
- **THEN** trang chi tiết của sự kiện đó mở và lượt tìm được lưu vào danh sách gần đây.

#### Scenario: Khách chọn một địa điểm gợi ý

- **WHEN** khách chọn một địa điểm trong nhóm Địa điểm
- **THEN** địa điểm được điền vào ô Ở đâu để khách tiếp tục tìm.

#### Scenario: Gợi ý không tải được hoặc không có kết quả

- **WHEN** yêu cầu gợi ý thất bại hoặc không có mục khớp
- **THEN** danh sách nói rõ không có gợi ý và khách vẫn gửi tìm kiếm được.

#### Scenario: Khách nhấn Escape trong danh sách gợi ý

- **WHEN** danh sách gợi ý đang mở và khách nhấn Escape
- **THEN** danh sách đóng, focus ở lại ô nhập và khung tìm kiếm trên điện thoại vẫn mở.

### Requirement: Trạng thái tải, trống và lỗi nhất quán

Trang danh sách và chi tiết sự kiện SHALL hiện khung tải giữ chỗ (skeleton) có nhãn trạng thái thay cho dòng chữ đang tải. Trạng thái trống và lỗi SHALL dùng một khối thông báo chung có hành động tiếp theo, và lỗi tải SHALL cho phép thử lại. Hiệu ứng skeleton SHALL dừng khi người dùng bật giảm chuyển động.

#### Scenario: Danh mục đang tải lần đầu

- **WHEN** khách mở trang chủ hoặc `/events` và Catalog chưa trả kết quả
- **THEN** trang hiện các thẻ giữ chỗ cùng thông báo trạng thái cho trình đọc màn hình.

#### Scenario: Chi tiết sự kiện không tải được

- **WHEN** Catalog lỗi khi tải trang sự kiện
- **THEN** trang phân biệt sự kiện không khả dụng với lỗi tạm thời, và lỗi tạm thời có nút thử lại.

### Requirement: Unified event detail

The buyer SHALL see one event detail page at `/events/:eventId` for events in both the legacy Concert and the Event + Performance model. `/concerts/:id` SHALL redirect to it and the organizer preview SHALL render the same template.

#### Scenario: Legacy link

- **WHEN** a buyer opens `/concerts/:id`
- **THEN** the browser lands on `/events/:id` with the same event, dates and tickets, and the purchase routes are unchanged.

### Requirement: Date selection and sale status

The page SHALL list each performance as a date card with date, time, venue, from-price and one of On sale, Sold out, Opens soon, Paused, Cancelled or Sale closed. Selecting a card SHALL set `?performance=`.

#### Scenario: Sold-out date

- **WHEN** every ticket of a performance has no availability
- **THEN** its card and the Get tickets panel say Sold out, not Sale closed, and offer no purchase action.

### Requirement: Get tickets panel

The panel SHALL offer a quantity from 1 to the per-account limit, carry it as `?qty=` to the waiting room, and show a call to action matching the sale status. Guests SHALL see Sign in to buy and return to the purchase route after sign-in. Organizer and staff accounts SHALL see why they cannot buy.

#### Scenario: Quantity carried

- **WHEN** a buyer chooses 3 tickets and joins the waiting room
- **THEN** the waiting room path carries `qty=3`.

### Requirement: Share and calendar

The page SHALL let the buyer share the event link (copying it when the Web Share API is unavailable) and download an `.ics` file for the selected performance.

#### Scenario: Add to calendar

- **WHEN** the buyer chooses Add to calendar
- **THEN** a calendar file with the event title, start, end and venue address downloads.
