import { AppState } from "./types";

export const INITIAL_STATE: AppState = {
  header: {
    line1: "SƠ ĐỒ CHỖ NGỒI DỰ KIẾN",
    line2: "ĐOÀN QUALCOMM LÀM VIỆC VỚI VIETTEL IDC",
    line3: "Sáng 27/7  •  Phòng Metaverse  •  Cửa vào bên phải",
    line4: "Bản dự kiến – thành phần dự kiến",
  },
  host: {
    columnLabel: "VIETTEL IDC (CHỦ NHÀ)",
    prefix: "C",
    center: { seatId: "C1", name: "Dr. Lê Bá Tân", title: "General Director" },
    rightSeats: [
      {
        seatId: "C2",
        name: "Mr. Đoàn Đại Phong",
        title: "Deputy General Director",
      },
      { seatId: "C4", name: "Mr. Vũ Anh Dũng", title: "Technical Manager" },
      {
        seatId: "C6",
        name: "Mr. Phạm Bảo Hiếu",
        title: "Director, Partnership SC",
      },
      {
        seatId: "C8",
        name: "Mr. Phạm Cao Đỉnh",
        title: "Deputy Director, Partnership SC",
      },
      {
        seatId: "C10",
        name: "Mr. Nguyễn Mạnh Tùng",
        title: "Acting Director, Digital Infra SC",
      },
    ],
    leftSeats: [
      {
        seatId: "C3",
        name: "Mrs. Tạ Thị Kiều Ly",
        title: "Chief Strategy Officer (CSO)",
      },
      {
        seatId: "C5",
        name: "Mr. Đồng Sỹ Cường",
        title: "Chief Technology Officer (CTO)",
      },
      {
        seatId: "C7",
        name: "Mr. Nguyễn Xuân Quỳnh",
        title: "Director, Northern Business Center",
      },
      {
        seatId: "C9",
        name: "Mr. Trần Đăng Dũng",
        title: "Director, Presale Department",
      },
    ],
  },
  guest: {
    columnLabel: "QUALCOMM (KHÁCH)",
    prefix: "K",
    center: {
      seatId: "K1",
      name: "Mr. Attila Tinic",
      title: "SVP, Chief Information Officer (CIO)",
    },
    rightSeats: [
      { seatId: "K2", name: "Mr. Ehsanul Islam", title: "VP, Engineering" },
      {
        seatId: "K4",
        name: "Mr. Vu Van Thanh",
        title: "Director, Business Development",
      },
      { seatId: "K6", name: "Mr. Phuong Pham", title: "IT Manager" },
    ],
    leftSeats: [
      { seatId: "K3", name: "Mr. Ozcan Eren", title: "Director, IT" },
      {
        seatId: "K5",
        name: "Mr. Pham Ngoc Khoa",
        title: "Director, Engineering",
      },
    ],
  },
  backdrop: {
    type: "flower",
    flowerCount: 2,
    customImageDataUrl: null,
  },
  colors: {
    hostAccent: "#CC0000",
    guestAccent: "#CC0000",
    titleColor: "#CC0000",
    previewBg: "#FFFFFF",
  },
  footerNote:
    "Nguyên tắc xếp chỗ: C1 ↔ K1 là trục chính; ghế càng gần trung tâm càng ưu tiên.",
  door: {
    label: "CỬA VÀO",
  },
};
