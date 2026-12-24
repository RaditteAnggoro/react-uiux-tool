// Made-up reports for the pictures in the documentation. Nothing here comes from a real report.

/** Runs in the browser: a balloon on a transparent background, as a PNG data URL. */
export function drawBalloon() {
  const canvas = document.createElement("canvas");
  canvas.width = 300;
  canvas.height = 400;
  const brush = canvas.getContext("2d");
  const shape = new Path2D("M150 8C70 8 12 66 12 140c0 70 62 118 104 172h68c42-54 104-102 104-172C288 66 230 8 150 8Z");
  brush.fillStyle = "#2F5DA8";
  brush.fill(shape);
  brush.save();
  brush.clip(shape);
  brush.fillStyle = "#F2B84B";
  for (const x of [60, 180]) brush.fillRect(x, 0, 60, 320);
  brush.fillStyle = "#16233D";
  brush.fillRect(0, 150, 300, 22);
  brush.restore();
  brush.strokeStyle = "#5B6474";
  brush.lineWidth = 3;
  brush.stroke(new Path2D("M120 312l8 36M180 312l-8 36"));
  brush.fillStyle = "#8A5A2B";
  brush.fillRect(122, 346, 56, 44);
  return canvas.toDataURL("image/png");
}

const story = [
  "The first flight left at dawn, before the wind reached the valley. Three teams shared one field and one weather report, and every pilot signed the same checklist.",
  "By noon the crew had logged forty landings. Each landing adds a line to this report, so the totals below always match the logbook on the field.",
  "Text goes around the balloon by itself. Move the picture, or drag a point of its outline, and the lines follow in Design, in the preview and in the printed PDF.",
  "The next season opens in April. New crews start with a short course on the ground, and the first flights are planned for the last week of the month.",
].join(" ");

/** An article with a picture, on the page and with the tokens of the given blank report. */
export const newsletter = (blank, image) => ({
  ...blank, id: "field-notes", title: "Field notes", datasets: [],
  styleTokens: { colors: { page: "#FFFFFF", primary: "#16233D", accent: "#2F5DA8", gold: "#F2B84B" } },
  bands: [
    { id: "title", kind: "reportTitle", height: 30, elements: [
      { id: "heading", type: "text", box: { x: 0, y: 3, width: 180, height: 12 }, props: { text: "Field notes", fontSize: 24, fontWeight: 700, color: "#16233D" } },
      { id: "subtitle", type: "text", box: { x: 0, y: 17, width: 180, height: 6 }, props: { text: "Balloon season, week 12", fontSize: 11, color: "#5B6474" } },
      { id: "rule", type: "rect", box: { x: 0, y: 26, width: 180, height: 0.8 }, props: { background: "#F2B84B" } },
    ] },
    { id: "story", kind: "detail", height: 130, elements: [
      { id: "article", type: "text", box: { x: 0, y: 4, width: 180, height: 122 }, props: { text: `${story} ${story}`, fontSize: 12, lineHeight: 1.45, color: "#111827" } },
      { id: "balloon", type: "image", box: { x: 62, y: 18, width: 54, height: 72 }, props: { src: image, alt: "Balloon", textWrap: "tight", wrapDistance: [2, 4, 2, 4] } },
    ] },
  ],
});

const label = (name, left, top, width, caption, style, extra = {}) => ({ type: "label", name, left, top, width, height: 70, caption, style, ...extra });
const text = "font-size: 9pt; color: #374151; text-align: left";
const head = "font-size: 9pt; font-weight: bold; color: #ffffff; background-color: #1f4e79; text-align: left";
const rows = [["Copy paper A4", "12", "48.00"], ["Printer toner", "2", "130.00"], ["Desk labels", "20", "15.00"], ["Archive boxes", "8", "36.00"]];

/** The small `.yrf` fixture with an order list instead of its test captions. */
export function deliveryNote(minimal) {
  const report = structuredClone(minimal);
  const [header, detail, footer] = report.layout.pages[0].bands;
  report.layout.reportHeader.objects[0].caption = "Delivery note";
  report.layout.reportHeader.objects[0].style = "font-weight: bold; text-align: left; font-size: 18pt; color: #1f4e79";
  report.layout.reportHeader.objects[0].left = 80;
  header.height = 330;
  header.objects = [
    label("customer", 80, 40, 900, "Example Trading Ltd", "font-weight: bold; font-size: 10pt; color: #111827; text-align: left"),
    label("address", 80, 120, 900, "12 Sample Street", text),
    label("number", 1300, 40, 780, "Number: DN-0042", `${text}; text-align: right`),
    label("date", 1300, 120, 780, "Date: 24 December 2026", `${text}; text-align: right`),
    label("h1", 80, 250, 1100, "Item", head, { backStyle: "1" }),
    label("h2", 1180, 250, 400, "Quantity", head, { backStyle: "1" }),
    label("h3", 1580, 250, 500, "Amount", head, { backStyle: "1" }),
  ];
  detail.height = 420;
  detail.objects = [
    ...rows.flatMap(([item, quantity, amount], row) => [
      label(`item${row}`, 80, 20 + row * 90, 1100, item, text),
      label(`quantity${row}`, 1180, 20 + row * 90, 400, quantity, text),
      label(`amount${row}`, 1580, 20 + row * 90, 500, amount, text),
    ]),
    { type: "line", name: "total", left: 80, top: 390, width: 2000, height: 0 },
  ];
  footer.objects[0].caption = "Signature";
  return report;
}
