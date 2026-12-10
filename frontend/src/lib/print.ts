/**
 * Prints a bill receipt without leaving the current page and without pop-up blockers:
 * the receipt route is loaded in an off-screen iframe which opens the browser print dialog itself.
 * Finalization is always persisted by the API BEFORE this is called.
 */
export function printReceipt(billId: number) {
  const id = "receipt-print-frame";
  document.getElementById(id)?.remove();

  const frame = document.createElement("iframe");
  frame.id = id;
  frame.title = "Receipt";
  frame.setAttribute("aria-hidden", "true");
  Object.assign(frame.style, {
    position: "fixed",
    right: "0",
    bottom: "0",
    width: "1px",
    height: "1px",
    border: "0",
    opacity: "0",
    pointerEvents: "none",
  });
  frame.src = `/receipt/${billId}?autoprint=1&embedded=1`;
  document.body.appendChild(frame);
}

export function openReceipt(billId: number) {
  window.open(`/receipt/${billId}`, "_blank", "noopener");
}
