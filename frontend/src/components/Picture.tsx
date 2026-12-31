import { Img } from "./lowData";
import type { Photo } from "../api";

interface Props {
  photo: Photo;
  sizes: string;
  priority?: boolean;
  alt?: string;
}

/** Responsive image. The parent reserves the box (aspect-ratio), so late-loading
 *  photos never push the search field or cards around. */
export function Picture({ photo, sizes, priority = false, alt }: Props) {
  const srcSet = photo.variants.map((v) => `${v.url} ${v.width}w`).join(", ");
  return (
    <Img
      src={photo.src}
      srcSet={srcSet || undefined}
      sizes={priority || !srcSet ? sizes : `auto, ${sizes}`}
      width={photo.width}
      height={photo.height}
      alt={alt ?? photo.alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      // @ts-expect-error fetchpriority is valid HTML but missing from React 18 types
      fetchpriority={priority ? "high" : "auto"}
      style={{ objectPosition: `${photo.focal_x * 100}% ${photo.focal_y * 100}%` }}
    />
  );
}
