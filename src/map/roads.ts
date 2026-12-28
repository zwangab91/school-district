import {
  LineSymbolizer,
  LineLabelSymbolizer,
  LineLabelPlacement,
  CenteredTextSymbolizer,
  type LabelRule,
  type PaintRule,
  type LabelSymbolizer,
} from "protomaps-leaflet";

function road(
  kind: string,
  fill: string,
  edge: string,
  width: number,
  line = 1.7,
): PaintRule[] {
  return [true, false].map((outline) => ({
    dataLayer: "roads",
    filter: (_, f) => f.props.kind === kind,
    symbolizer: new LineSymbolizer({
      color: outline ? edge : fill,
      lineCap: "round",
      lineJoin: "round",
      width: (z: number, f) => {
        const factor = Math.pow(1.35, Math.max(-6, Math.min(5, z - 13)));
        const scale = f?.props.is_link ? 0.65 : 1;
        return factor * (width + (outline ? line : 0)) * scale;
      },
    }),
  }));
}

export const roads: PaintRule[] = [
  ...road("minor_road", "#ffffff", "#dfe4e7", 1.55, 1.15),
  ...road("major_road", "#ffffff", "#ced7df", 3.8),
  ...road("highway", "#ffedbc", "#efd191", 4.65, 1.6),
];

const shield: LabelSymbolizer = {
  place(_, geom, f) {
    const ref = f.props.shield_text;
    if (!ref || String(ref).length > 4) return;
    const line = geom.reduce(
      (best, row) => (best.length > row.length ? best : row),
      [],
    );
    if (line.length < 2) return;
    const anchor = line[Math.floor(line.length * 0.5)];
    const { x, y } = anchor;
    const w = String(ref).length > 2 ? 13 : 10;
    return [
      {
        anchor,
        deduplicationKey: "route-" + ref,
        deduplicationDistance: 315,
        bboxes: [
          { minX: x - w - 3, minY: y - 12, maxX: x + w + 3, maxY: y + 12 },
        ],
        draw(ctx) {
          ctx.save();
          ctx.fillStyle = "#ffffff";
          ctx.lineWidth = 1.3;
          ctx.strokeStyle = "#81909d";
          ctx.beginPath();
          ctx.roundRect(-w, -8.5, 2 * w, 17, 6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#425261";
          ctx.font = "bold 10px Arial,sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(ref), 0, 0.8);
          ctx.restore();
        },
      },
    ];
  },
};
const abbrev: Record<string, string> = {
  Street: "St",
  Avenue: "Ave",
  Road: "Rd",
  Drive: "Dr",
  Lane: "Ln",
  Way: "Way",
  Boulevard: "Blvd",
  Parkway: "Pkwy",
  Expressway: "Expy",
  Highway: "Hwy",
  Court: "Ct",
  East: "E",
  North: "N",
  West: "W",
  South: "S",
};
function roadName(kind: string, minzoom: number, size: number): LabelRule {
  const text = new LineLabelSymbolizer({
    font: "500 " + size + "px Arial,sans-serif",
    fill: "#586775",
    stroke: "#ffffff",
    width: 2.6,
    position: LineLabelPlacement.Center,
    repeatDistance: 380,
  });
  return {
    dataLayer: "roads",
    minzoom,
    filter: (_, f) => f.props.kind === kind,
    symbolizer: {
      place(layout, geom, f) {
        if (typeof f.props.name !== "string") return;
        const name = f.props.name.replace(
          /\b[A-Z][a-z]+\b/g,
          (w) => abbrev[w] || w,
        );
        return text.place(layout, geom, { ...f, props: { ...f.props, name } });
      },
    },
  };
}

export const streetLabels: LabelRule[] = [
  {
    dataLayer: "roads",
    minzoom: 9,
    filter: (_, f) => f.props.kind === "highway",
    symbolizer: shield,
  },
  roadName("major_road", 12, 11.2),
  {
    dataLayer: "pois",
    minzoom: 13,
    filter: (_, f) => f.props.kind === "park" && Number(f.props.min_zoom) <= 13,
    symbolizer: new CenteredTextSymbolizer({
      font: "500 11px Arial,sans-serif",
      fill: "#267242",
      stroke: "#f8fff4",
      width: 2,
      maxLineChars: 15,
    }),
  },
  roadName("minor_road", 15, 10.5),
];
