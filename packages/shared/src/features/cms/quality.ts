/** What the quality and warranty block on the home page says until staff write their own. */
export const QUALITY_DEFAULTS = {
  subtitleAr: "الجودة والضمان",
  subtitleEn: "Quality and warranty",
  titleAr: "خامة تعتمد عليها، وضمان في ضهرك.",
  titleEn: "Fabric you can count on, backed by a warranty.",
  bodyAr:
    "بنصنع السكراب في مصنعنا: خامة مريحة، تقفيل متقن يستحمل الشيفت الطويل، وجيوب عملية لكل حاجة محتاجها.\n- ضمان على الوبر وعيوب الصناعة\n- خامة مجموعة إيليت ضمانها 6 شهور\n- خامة مجموعة كلاسيك ضمانها 3 شهور\n- عاين المقاس والخامة والمندوب موجود",
  bodyEn:
    "We make our scrubs in our own factory: comfortable fabric, careful finishing that stands up to long shifts, and pockets you will actually use.\n- Warranty against pilling and manufacturing defects\n- Elite collection fabric: 6 months\n- Classic collection fabric: 3 months\n- Check size and fabric while the courier is there",
  ctaTextAr: "تسوق دلوقتي",
  ctaTextEn: "Shop now",
  ctaUrl: "/shop",
  secondaryCtaTextAr: "تفاصيل الضمان",
  secondaryCtaTextEn: "Warranty details",
  secondaryCtaUrl: "/help/returns",
  bgColor: "#073b36",
  textColor: "#ffffff",
};

/** A close-up of the shop's own fabric, shown when the block has no photo. */
export const QUALITY_PHOTO = "/images/scrub-vibe/fabric-detail.webp";

/** Splits what staff typed, keeping its order: lines starting with a dash or tick form a checklist. */
export function splitBody(body: string | null) {
  const blocks: { ticked: boolean; lines: string[] }[] = [];
  for (const line of (body ?? "").split("\n").map((text) => text.trim()).filter(Boolean)) {
    const point = /^[-•*✓✔]\s*(.+)$/.exec(line);
    const ticked = Boolean(point);
    const text = point ? point[1] : line;
    const last = blocks.at(-1);
    if (last?.ticked === ticked) last.lines.push(text);
    else blocks.push({ ticked, lines: [text] });
  }
  return blocks;
}
