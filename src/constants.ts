import { AppState } from "./types";

export const INITIAL_STATE: AppState = {
  header: {
    line1: "SƠ ĐỒ CHỖ NGỒI DỰ KIẾN",
    line2: "",
    line3: "",
    line4: "",
  },
  host: {
    columnLabel: "",
    prefix: "C",
    center: { seatId: "C1", name: "", title: "" },
    rightSeats: [{ seatId: "C2", name: "", title: "" }],
    leftSeats: [{ seatId: "C3", name: "", title: "" }],
  },
  guest: {
    columnLabel: "",
    prefix: "K",
    center: { seatId: "K1", name: "", title: "" },
    rightSeats: [{ seatId: "K2", name: "", title: "" }],
    leftSeats: [{ seatId: "K3", name: "", title: "" }],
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
  footerNote: "",
  door: {
    label: "CỬA VÀO",
  },
  showSeatChairs: false,
  density: "comfortable",
  seatAlignment: "center",
};
