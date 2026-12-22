import QRCode from "qrcode";

export function generateTicketQrDataUrl(code: string) {
  return QRCode.toDataURL(code, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 220,
  });
}
