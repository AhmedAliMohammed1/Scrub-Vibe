import Image, { getImageProps } from "next/image";

interface BannerImageProps {
  src: string;
  /** Shown instead of src below the md breakpoint. */
  phoneSrc?: string | null;
  alt: string;
  sizes: string;
  className: string;
  priority?: boolean;
}

/** Fills its parent with the banner photo, or with the phone photo on phones. */
export function BannerImage({ src, phoneSrc, alt, sizes, className, priority = false }: BannerImageProps) {
  const fetchPriority = priority ? "high" : "auto";
  if (!phoneSrc || phoneSrc === src) {
    return <Image src={src} alt={alt} fill sizes={sizes} className={className} preload={priority} fetchPriority={fetchPriority} />;
  }

  // No preload here: it would fetch the computer photo on phones too.
  const shared = { alt, fill: true, className, fetchPriority, loading: priority ? "eager" : "lazy" } as const;
  const { props: phone } = getImageProps({ ...shared, src: phoneSrc, sizes: "100vw" });
  const { props: wide } = getImageProps({ ...shared, src, sizes });

  return (
    <picture>
      <source media="(max-width: 767px)" srcSet={phone.srcSet} sizes="100vw" />
      <img {...wide} alt={alt} />
    </picture>
  );
}
