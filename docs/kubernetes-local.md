# Chạy TicketBox trên Kubernetes bằng kind

kind chạy một cluster Kubernetes ngay trong Docker trên máy bạn. Cần Docker, `kind`, `kubectl`, khoảng 7 GB RAM trống và file `.env.dev` (copy từ `.env.dev.example`).

## Cách nhanh

```sh
docker compose --env-file .env.dev stop     # kind và Compose cùng dùng cổng 18091
scripts/k8s/up.sh                           # lần đầu khoảng 10-15 phút
node scripts/smoke.mjs                      # kiểm tra (xem ghi chú mật khẩu bên dưới)
scripts/k8s/down.sh                         # xóa cluster cùng toàn bộ dữ liệu
```

Web ở http://localhost:18091. Tài khoản demo: `admin@ticketbox.com`, `organizer@ticketbox.com`, `staff@ticketbox.com`, `audience@ticketbox.com`, mật khẩu `password123` (hoặc `DEMO_ACCOUNTS_PASSWORD` nếu bạn đặt; khi đó chạy `TICKETBOX_DEMO_PASSWORD=<mật khẩu> node scripts/smoke.mjs`).

Tùy chọn của `up.sh`: `--skip-build` (dùng image đã có), `--no-seed` (không nạp dữ liệu demo), `--env-file FILE`. Chạy lại `up.sh` giữ nguyên dữ liệu, nhưng đưa số bản sao về 1.

## Làm từng bước bằng tay

Làm theo thứ tự này để hiểu `up.sh` đang làm gì. Đặt trước cho gọn:

```sh
alias k='kubectl --context kind-ticketbox -n ticketbox'
```

1. **Tạo cluster.** File cấu hình nối cổng 18091 của máy vào cổng 30080 trong cluster.
   ```sh
   kind create cluster --config deploy/k8s/kind-cluster.yaml
   ```
   Lệnh này cũng chuyển context mặc định của `kubectl` sang `kind-ticketbox`.
2. **Build image và nạp vào cluster.** Cluster không thấy image trên máy bạn cho tới khi được nạp.
   ```sh
   docker compose --env-file .env.dev build identity catalog ticketing checkin payment notification gateway
   for i in identity catalog ticketing checkin payment notification web; do
     kind load docker-image --name ticketbox ticketbox-$i:local
   done
   ```
3. **Tạo namespace, Secret và ConfigMap.** Secret lấy từ file env nên không nằm trong Git.
   ```sh
   kubectl --context kind-ticketbox apply -f deploy/k8s/overlays/local/namespace.yaml
   k create secret generic ticketbox-env --from-env-file=<(grep -E '^[A-Z0-9_]+=.' .env.dev)   # bỏ các dòng trống
   for s in identity catalog ticketing checkin; do
     k create configmap $s-db-init --from-file=10-runtime.sql=infra/postgres/$s-init.sql
   done
   k create configmap smtp-app --from-file=server.cjs=infra/smtp/server.cjs
   ```
4. **Deploy.** Xem trước YAML cuối cùng rồi mới áp dụng.
   ```sh
   kubectl kustomize deploy/k8s/overlays/local | less
   kubectl --context kind-ticketbox apply -k deploy/k8s/overlays/local
   k get pods --watch          # Ctrl+C khi tất cả đã Running và READY 1/1
   ```
5. **Nạp dữ liệu demo** (khoảng 4 phút).
   ```sh
   k create configmap seed-script --from-file=demo.mjs=scripts/seed/demo.mjs
   k apply -f deploy/k8s/seed-job.yaml
   k logs -f job/seed
   ```

## Cấu trúc manifest

| Thư mục | Nội dung |
| --- | --- |
| `deploy/k8s/base` | 6 service và gateway: Deployment và Service. Giống nhau trên kind và AWS. |
| `deploy/k8s/overlays/local` | PostgreSQL, Redis, RabbitMQ, object store giả S3, SMTP giả, địa chỉ localhost. |

## Thử khả năng của Kubernetes

```sh
k scale deployment/ticketing --replicas=2    # nhân bản
k get pods -l app=ticketing
k delete pod <tên-pod>                       # pod mới tự được tạo
k rollout restart deployment/ticketing       # cập nhật cuốn chiếu
k rollout status deployment/ticketing
```

Tăng cả sáu service và gateway lên 2 bản dùng khoảng 6,5 GB RAM.

## Khi có lỗi

| Câu hỏi | Lệnh |
| --- | --- |
| Pod nào hỏng? | `k get pods` |
| Vì sao pod không chạy? | `k describe pod <tên>`, đọc mục Events ở cuối |
| App báo gì? | `k logs deployment/ticketing`; lần chạy trước: `k logs <pod> --previous` |
| Vào trong database | `k exec -it ticketing-db-0 -- psql -U ticketing_owner -d ticketbox_ticketing` |

- `ImagePullBackOff` ở image `ticketbox-*`: chưa `kind load`.
- `Pending`: không đủ RAM; giảm số bản sao.
- Đổi mật khẩu database hoặc RabbitMQ trong file env sau khi đã tạo cluster sẽ làm service không kết nối được. Chạy `down.sh` rồi `up.sh` lại.

## Thanh toán

- **MOCK** hoạt động đầy đủ trên kind.
- **VNPAY sandbox**: mở trang thanh toán và trả bằng thẻ test được, nhưng đơn **không tự chuyển sang đã thanh toán**. VNPAY không gọi IPN về localhost được, còn API truy vấn của sandbox trả mã 99 `Unexpected error` (kiểm tra ngày 2026-12-09). Muốn đơn được xác nhận thì IPN URL phải là địa chỉ HTTPS công khai trỏ về hệ thống.
