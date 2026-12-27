// src/components/PageHeaderPhoto.tsx
//
// The photo and the navy shade behind a page header (switch pageHeaderPhotos), drawn by PageHero for the five pages named in
// src/lib/pageHeaderPhotos.ts. They sit behind the header's own content as absolutely placed layers, so the header keeps the
// height it has without them. The photo is decoration: empty alt text, hidden from a screen reader, never what a word rests on
// alone, because the shade over it keeps every line of words at 4.5 to 1 or better.
//
// The photos are the five hall photos in src/assets, in the WebP files scripts/images.mjs writes at 1024 pixels wide, and at 640 for phones. A header is at most
// about 1280 by 250 pixels, softened and under a shade, so that 1024 pixels is enough on any wider screen. Neither copy asks for a high
// priority: it is decoration, and the page's words and scripts go first.
import { HEADER_PHOTOS, zoomOf, SOFTENING_CSS, evenShadeCss, fallShadeCss, type HeaderPhotoPage, type SlideNumber } from '@/lib/pageHeaderPhotos'
import slide1 from '@/assets/generated/LCA_Slide_1-1024.webp'
import slide2 from '@/assets/generated/LCA_Slide_2-1024.webp'
import slide3 from '@/assets/generated/LCA_Slide_3-1024.webp'
import slide4 from '@/assets/generated/LCA_Slide_4-1024.webp'
import slide5 from '@/assets/generated/LCA_Slide_5-1024.webp'
import small1 from '@/assets/generated/LCA_Slide_1-640.webp'
import small2 from '@/assets/generated/LCA_Slide_2-640.webp'
import small3 from '@/assets/generated/LCA_Slide_3-640.webp'
import small4 from '@/assets/generated/LCA_Slide_4-640.webp'
import small5 from '@/assets/generated/LCA_Slide_5-640.webp'

/** Each photo's 1024 pixel WebP, with its height at that width (619, 768, 768, 441 and 768), and its 640 pixel copy for phones. */
const SLIDES: Record<SlideNumber, { src: string; small: string; height: number }> = {
  1: { src: slide1, small: small1, height: 619 },
  2: { src: slide2, small: small2, height: 768 },
  3: { src: slide3, small: small3, height: 768 },
  4: { src: slide4, small: small4, height: 441 },
  5: { src: slide5, small: small5, height: 768 },
}

export function PageHeaderPhoto({ page }: { page: HeaderPhotoPage }) {
  const setting = HEADER_PHOTOS[page]
  const slide = SLIDES[setting.slide]
  const at = `${setting.focusX}% ${setting.focusY}%`
  return (
    <>
      <div aria-hidden="true" data-slot="header-photo" data-photo-page={page} className="absolute inset-0 -z-20 overflow-hidden">
        <picture>
          <source media="(max-width: 640px)" srcSet={slide.small} />
          <img
            src={slide.src}
            width={1024}
            height={slide.height}
            alt=""
            loading="eager"
            decoding="async"
            className="absolute inset-0 size-full object-cover"
            style={{ objectPosition: at, transformOrigin: at, transform: `scale(${zoomOf(page)})`, filter: `blur(${SOFTENING_CSS})` }}
          />
        </picture>
      </div>
      {/* Below 901 pixels the words run nearly edge to edge, so the shade is even; from 901 it holds to the end of the words and falls to nothing at the right edge. */}
      <div aria-hidden="true" data-slot="header-photo-shade" className="absolute inset-0 -z-10 min-[901px]:hidden" style={{ background: evenShadeCss(page) }} />
      <div aria-hidden="true" data-slot="header-photo-shade" className="absolute inset-0 -z-10 max-[900.5px]:hidden" style={{ background: fallShadeCss(page) }} />
    </>
  )
}
