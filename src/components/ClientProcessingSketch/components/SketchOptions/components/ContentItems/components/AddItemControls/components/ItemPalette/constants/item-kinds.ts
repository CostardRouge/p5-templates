import {
  Type as TextIcon,
  Heading as TitleIcon,
  Info as MetaIcon,
  Image as ImageIcon,
  Layers as StackIcon,
  PaintBucket as BgIcon,
  Blocks as SketchIcon,
  Clapperboard as SequenceIcon,
  Terminal as SpecsIcon,
  QrCode as QrCodeIcon,
  PanelBottom as BandIcon,
  Grid3x3 as FramesIcon,
  ListOrdered as BreakdownIcon,
  Tag as BadgeIcon,
  Gauge as GaugeIcon,
  Activity as SparklineIcon,
  Hash as CounterIcon,
  Crosshair as CrosshairsIcon,
  Palette as SwatchIcon,
  Text as ReadoutIcon,
  SquareDot as VectorIcon,
  Box as Vector3DIcon,
  Scan as BoundingBoxIcon,
} from "lucide-react";
import {
  ItemKind,
  ItemKindGroup,
  ItemKindMeta,
} from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/AddItemControls/components/ItemPalette/types/item-kinds";

export const ITEM_ORDER: ItemKind[] = [
  "sketch",
  "sequence",
  "text",
  "title",
  "image",
  "images-stack",
  "meta",
  "specs",
  "breakdown",
  "background",
  "qrcode",
  "band",
  "frames",
  "hud-badge",
  "hud-gauge",
  "hud-sparkline",
  "hud-counter",
  "hud-crosshairs",
  "hud-swatch",
  "hud-readout",
  "hud-vector",
  "hud-vector3d",
  "hud-bounding-box",
];

// Palette sections: nineteen flat tiles read as a wall, so the popover groups
// the telemetry family under its own eyebrow.
export const ITEM_GROUPS: ItemKindGroup[] = [
  {
    label: "Content",
    kinds: [
      "sketch",
      "sequence",
      "text",
      "title",
      "image",
      "images-stack",
      "meta",
      "specs",
      "breakdown",
      "background",
      "qrcode",
      "band",
      "frames",
    ],
  },
  {
    label: "HUD / telemetry",
    kinds: [
      "hud-badge",
      "hud-gauge",
      "hud-sparkline",
      "hud-counter",
      "hud-crosshairs",
      "hud-swatch",
      "hud-readout",
      "hud-vector",
      "hud-vector3d",
      "hud-bounding-box",
    ],
  },
];

export const ITEM_META: Record<ItemKind, ItemKindMeta> = {
  text: {
    label: "Text",
    Icon: TextIcon,
    description: "Add a text block",
  },
  title: {
    label: "Title",
    Icon: TitleIcon,
    description: "Headline with a timed display window (falls back to the sketch name)",
  },
  meta: {
    label: "Meta",
    Icon: MetaIcon,
    description: "Title, author, date, etc.",
  },
  specs: {
    label: "Specs",
    Icon: SpecsIcon,
    description: "Technical overlay of the sketch settings",
  },
  breakdown: {
    label: "Breakdown",
    Icon: BreakdownIcon,
    description: "Step-by-step diff: the sketch stabilizes while each changed parameter is narrated",
  },
  band: {
    label: "Band",
    Icon: BandIcon,
    description: "Blurred glass across the bottom or the top, with a title and an optional slider",
  },
  frames: {
    label: "Frames",
    Icon: FramesIcon,
    description: "This sketch several times: a contact sheet of its loop, looks side by side, a close-up",
  },
  "hud-badge": {
    label: "Badge",
    Icon: BadgeIcon,
    description: "Text line of live values (sketch identity, resolution, fps…)",
  },
  "hud-gauge": {
    label: "Gauge",
    Icon: GaugeIcon,
    description: "Bar readout bound to a live source",
  },
  "hud-sparkline": {
    label: "Sparkline",
    Icon: SparklineIcon,
    description: "Rolling mini-plot of a live source",
  },
  "hud-counter": {
    label: "Counter",
    Icon: CounterIcon,
    description: "Big numeric readout bound to a live source",
  },
  "hud-crosshairs": {
    label: "Crosshairs",
    Icon: CrosshairsIcon,
    description: "Guide lines through a tracked point",
  },
  "hud-swatch": {
    label: "Swatch",
    Icon: SwatchIcon,
    description: "Live colour chip bound to a colour source",
  },
  "hud-readout": {
    label: "Readout",
    Icon: ReadoutIcon,
    description: "Label + a live text value (a font, a preset, any parameter)",
  },
  "hud-vector": {
    label: "Vector",
    Icon: VectorIcon,
    description: "Mini x/y map of a point, in relative or absolute coordinates",
  },
  "hud-vector3d": {
    label: "Vector 3D",
    Icon: Vector3DIcon,
    description: "An x/y/z parameter as a box, three maps, bars or a gizmo",
  },
  "hud-bounding-box": {
    label: "Bounding box",
    Icon: BoundingBoxIcon,
    description: "Labelled region-of-interest frame",
  },
  image: {
    label: "Image",
    Icon: ImageIcon,
    description: "Single image",
  },
  "images-stack": {
    label: "Image stack",
    Icon: StackIcon,
    description: "Multiple images",
  },
  background: {
    label: "Background",
    Icon: BgIcon,
    description: "Backdrop / fill",
  },
  sketch: {
    label: "Sketch",
    Icon: SketchIcon,
    description: "Another sketch, running in its own buffer as a layer",
  },
  sequence: {
    label: "Sequence",
    Icon: SequenceIcon,
    description:
      "A reel: whole sketches, splash and loading screens cut together with GL transitions, camera moves and a film grade",
  },
  qrcode: {
    label: "QR code",
    Icon: QrCodeIcon,
    description: "Scannable link to the current URL",
  },
};
