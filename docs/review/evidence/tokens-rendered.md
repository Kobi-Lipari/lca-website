# Design tokens as rendered on the live pages

Counted from computed styles of visible elements on 28 public pages (the pages in `screens/` except give-address, search-results, club-page-2, join-adult, tournaments-weekend, tournaments-map and contact-club), signed out, on 2026-12-18. One count is one element. "Pages" counts how many of the 33 pages show the value. Colors are shown as hex (with alpha when under 1). Code definitions: `tokens-code.md`. Method: for every visible element, read `getComputedStyle`; text properties only for elements that hold text directly; background, border, radius and shadow for every box. Spacing counts padding top and left, and row gap of flex and grid boxes.


## 1280 wide, light


#### Type: size / weight

| Value | Count | Pages it appears on |
|---|---|---|
| 14.5px / 400 | 588 | 28 |
| 14px / 600 | 348 | 28 |
| 14px / 500 | 324 | 28 |
| 14px / 400 | 311 | 26 |
| 16px / 400 | 185 | 28 |
| 12px / 600 | 127 | 28 |
| 16px / 600 | 96 | 13 |
| 13.5px / 400 | 84 | 28 |
| 18px / 700 | 83 | 5 |
| 12px / 400 | 67 | 10 |
| 13px / 500 | 58 | 28 |
| 18px / 600 | 45 | 27 |
| 13px / 700 | 40 | 28 |
| 13px / 400 | 28 | 28 |
| 36px / 700 | 27 | 26 |
| 20px / 700 | 27 | 9 |
| 11.5px / 400 | 24 | 1 |
| 16px / 700 | 20 | 4 |
| 10px / 500 | 19 | 1 |
| 12px / 500 | 16 | 6 |
| 10px / 600 | 13 | 8 |
| 16px / 500 | 13 | 2 |
| 20px / 600 | 12 | 5 |
| 13.5px / 500 | 12 | 1 |
| 24px / 700 | 12 | 4 |
| 24px / 600 | 12 | 1 |
| 14px / 700 | 8 | 2 |
| 12px / 700 | 8 | 3 |
| 15px / 500 | 7 | 1 |
| 10px / 400 | 7 | 2 |

42 distinct values; 14 appear on one page only.

#### Font families

| Value | Count | Pages it appears on |
|---|---|---|
| Geist Variable | 2612 | 28 |
| Fraunces Variable | 40 | 28 |
| Roboto | 7 | 2 |

3 distinct values; 0 appear on one page only.

#### Line height (ratio to size)

| Value | Count | Pages it appears on |
|---|---|---|
| 1.5 | 1064 | 28 |
| 1.43 | 907 | 28 |
| 1.33 | 237 | 28 |
| 1.63 | 89 | 23 |
| 1.56 | 86 | 8 |
| 1.45 | 84 | 28 |
| 1 | 45 | 9 |
| 1.4 | 38 | 15 |
| 1.38 | 29 | 3 |
| 1.25 | 28 | 27 |

16 distinct values; 4 appear on one page only.

#### Letter spacing

| Value | Count | Pages it appears on |
|---|---|---|
| 0.96px | 112 | 28 |
| -0.18px | 27 | 27 |
| -0.9px | 25 | 25 |
| 0.6px | 17 | 3 |
| 0.25px | 12 | 1 |
| 0.325px | 12 | 1 |
| -0.2px | 8 | 1 |
| 1px | 7 | 7 |
| 0.5px | 6 | 1 |
| 1.92px | 6 | 6 |

20 distinct values; 12 appear on one page only.

#### Text colors

| Value | Count | Pages it appears on |
|---|---|---|
| #ffffff | 1145 | 28 |
| #1a2744 | 834 | 28 |
| #5b6478 | 318 | 24 |
| #c8a94a | 113 | 28 |
| oklab(0.999994 0.0000455677 0.0000200868 / 0.8) | 87 | 28 |
| oklab(0.999994 0.0000455677 0.0000200868 / 0.6) | 58 | 28 |
| #866a1e | 33 | 1 |
| oklab(0.502987 -0.00228964 -0.0337275 / 0.5) | 28 | 1 |
| #f0d07a | 13 | 2 |
| oklab(0.999994 0.0000455677 0.0000200868 / 0.7) | 8 | 8 |
| #cfd6e4 | 7 | 1 |
| #000000 | 7 | 2 |
| oklab(0.999994 0.0000455678 0.0000200868 / 0.65) | 3 | 3 |
| #705718 | 2 | 2 |
| #dfe4ef | 1 | 1 |
| #e2c873 | 1 | 1 |
| #f1dc9a | 1 | 1 |

17 distinct values; 6 appear on one page only.

#### Background colors

| Value | Count | Pages it appears on |
|---|---|---|
| #ffffff | 247 | 28 |
| #1a2744 | 123 | 28 |
| #c8a94a | 88 | 28 |
| #f7f8fa | 63 | 5 |
| #94a3b8 | 12 | 1 |
| #f5f5f5 | 8 | 2 |
| oklab(0.744047 -0.00232133 0.119054 / 0.15) | 6 | 2 |
| oklab(0.978926 -0.000227749 -0.00283253 / 0.4) | 6 | 1 |
| oklab(0.744047 -0.00232133 0.119054 / 0.05) | 6 | 6 |
| oklab(0.744047 -0.00232133 0.119054 / 0.25) | 3 | 1 |
| oklab(0.999994 0.0000455678 0.0000200868 / 0.06) | 2 | 1 |
| #e5e3df | 2 | 2 |
| #e6e6e6 | 2 | 2 |
| #0d1322 | 1 | 1 |
| #0d1322 @0.55 | 1 | 1 |
| #c8a94a @0.18 | 1 | 1 |
| #0d1322 @0.62 | 1 | 1 |
| oklab(0.999994 0.0000455678 0.0000200868 / 0.1) | 1 | 1 |
| oklch(0.704 0.04 256.788) | 1 | 1 |
| oklab(0.978926 -0.000227749 -0.00283253 / 0.2) | 1 | 1 |

25 distinct values; 16 appear on one page only.

#### Border (width and color)

| Value | Count | Pages it appears on |
|---|---|---|
| 1px rgb(229, 231, 237) | 200 | 25 |
| 1px rgba(0, 0, 0, 0) | 74 | 28 |
| 3px rgb(200, 169, 74) | 34 | 28 |
| 1px rgb(124, 132, 150) | 34 | 8 |
| 1px oklab(0.999994 0.0000455678 0.0000200868 / 0.15) | 32 | 28 |
| 1px oklab(0.999994 0.0000455677 0.0000200868 / 0.7) | 28 | 28 |
| 1px oklab(0.999994 0.0000455678 0.0000200868 / 0.72) | 4 | 1 |
| 1px oklab(0.744047 -0.00232133 0.119054 / 0.5) | 4 | 2 |
| 2px rgb(26, 115, 232) | 2 | 2 |
| 1px rgba(255, 255, 255, 0.2) | 1 | 1 |
| 1px rgba(226, 200, 115, 0.45) | 1 | 1 |
| 1px rgba(255, 255, 255, 0.14) | 1 | 1 |
| 3px rgb(26, 39, 68) | 1 | 1 |
| 1px oklab(0.999994 0.0000455678 0.0000200868 / 0.1) | 1 | 1 |
| 1px oklab(0.744047 -0.00232133 0.119054 / 0.7) | 1 | 1 |

20 distinct values; 12 appear on one page only.

#### Corner radius

| Value | Count | Pages it appears on |
|---|---|---|
| 8px | 261 | 28 |
| 14px | 192 | 28 |
| 10px | 164 | 28 |
| 3.35544e+07px | 133 | 10 |
| 6px | 18 | 3 |
| 2px | 6 | 3 |
| 50% | 6 | 3 |
| 18px | 4 | 3 |
| 4px | 2 | 1 |

9 distinct values; 1 appear on one page only.

#### Shadows

| Value | Count | Pages it appears on |
|---|---|---|
| rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0 | 171 | 28 |
| rgba(0, 0, 0, 0.3) 0px 1px 4px -1px | 4 | 2 |
| rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgb(255, 255, 255) 0px | 1 | 1 |

3 distinct values; 1 appear on one page only.

#### Padding (top and left)

| Value | Count | Pages it appears on |
|---|---|---|
| 16px | 334 | 28 |
| 6px | 214 | 28 |
| 12px | 202 | 20 |
| 8px | 164 | 28 |
| 24px | 126 | 27 |
| 20px | 81 | 16 |
| 32px | 64 | 28 |
| 10px | 64 | 13 |
| 14px | 44 | 28 |
| 2px | 29 | 5 |
| 42px | 28 | 28 |
| 40px | 24 | 18 |
| 4px | 18 | 11 |
| 18px | 6 | 1 |
| 22px | 5 | 1 |
| 48px | 5 | 4 |
| 44px | 4 | 1 |
| 7px | 3 | 1 |
| 65px | 1 | 1 |
| 11px | 1 | 1 |

22 distinct values; 8 appear on one page only.

#### Row gap in flex and grid boxes

| Value | Count | Pages it appears on |
|---|---|---|
| 8px | 746 | 28 |
| 4px | 313 | 28 |
| 6px | 164 | 28 |
| 12px | 101 | 28 |
| 16px | 83 | 11 |
| 10px | 64 | 28 |
| 20px | 28 | 28 |
| 36px | 28 | 28 |
| 2px | 18 | 2 |
| 32px | 10 | 9 |
| 24px | 7 | 5 |
| 40px | 4 | 4 |
| 48px | 2 | 2 |
| 14px | 1 | 1 |
| 28px | 1 | 1 |

15 distinct values; 2 appear on one page only.

## 1280 wide, dark


#### Type: size / weight

| Value | Count | Pages it appears on |
|---|---|---|
| 14.5px / 400 | 588 | 28 |
| 14px / 600 | 348 | 28 |
| 14px / 500 | 324 | 28 |
| 14px / 400 | 311 | 26 |
| 16px / 400 | 185 | 28 |
| 12px / 600 | 127 | 28 |
| 16px / 600 | 96 | 13 |
| 13.5px / 400 | 84 | 28 |
| 18px / 700 | 83 | 5 |
| 12px / 400 | 67 | 10 |
| 13px / 500 | 58 | 28 |
| 18px / 600 | 45 | 27 |
| 13px / 700 | 40 | 28 |
| 13px / 400 | 28 | 28 |
| 36px / 700 | 27 | 26 |
| 20px / 700 | 27 | 9 |
| 11.5px / 400 | 24 | 1 |
| 16px / 700 | 20 | 4 |
| 10px / 500 | 19 | 1 |
| 12px / 500 | 16 | 6 |
| 10px / 600 | 13 | 8 |
| 16px / 500 | 13 | 2 |
| 20px / 600 | 12 | 5 |
| 13.5px / 500 | 12 | 1 |
| 24px / 700 | 12 | 4 |
| 24px / 600 | 12 | 1 |
| 14px / 700 | 8 | 2 |
| 12px / 700 | 8 | 3 |
| 15px / 500 | 7 | 1 |
| 10px / 400 | 7 | 2 |

42 distinct values; 14 appear on one page only.

#### Font families

| Value | Count | Pages it appears on |
|---|---|---|
| Geist Variable | 2612 | 28 |
| Fraunces Variable | 40 | 28 |
| Roboto | 7 | 2 |

3 distinct values; 0 appear on one page only.

#### Line height (ratio to size)

| Value | Count | Pages it appears on |
|---|---|---|
| 1.5 | 1064 | 28 |
| 1.43 | 907 | 28 |
| 1.33 | 237 | 28 |
| 1.63 | 89 | 23 |
| 1.56 | 86 | 8 |
| 1.45 | 84 | 28 |
| 1 | 45 | 9 |
| 1.4 | 38 | 15 |
| 1.38 | 29 | 3 |
| 1.25 | 28 | 27 |

16 distinct values; 4 appear on one page only.

#### Letter spacing

| Value | Count | Pages it appears on |
|---|---|---|
| 0.96px | 112 | 28 |
| -0.18px | 27 | 27 |
| -0.9px | 25 | 25 |
| 0.6px | 17 | 3 |
| 0.25px | 12 | 1 |
| 0.325px | 12 | 1 |
| -0.2px | 8 | 1 |
| 1px | 7 | 7 |
| 0.5px | 6 | 1 |
| 1.92px | 6 | 6 |

20 distinct values; 12 appear on one page only.

#### Text colors

| Value | Count | Pages it appears on |
|---|---|---|
| #ffffff | 1134 | 28 |
| #e4e8f1 | 760 | 28 |
| #a6b1c8 | 318 | 24 |
| #c8a94a | 113 | 28 |
| oklab(0.999994 0.0000455677 0.0000200868 / 0.8) | 87 | 28 |
| #1a2744 | 76 | 28 |
| #c4ccdf | 61 | 28 |
| #d8bf6a | 34 | 2 |
| oklab(0.759241 -0.00293627 -0.0350983 / 0.7) | 28 | 1 |
| #f0d07a | 13 | 2 |
| #131c31 | 9 | 6 |
| oklab(0.999994 0.0000455677 0.0000200868 / 0.7) | 8 | 8 |
| #cfd6e4 | 7 | 1 |
| #000000 | 7 | 2 |
| #dfe4ef | 1 | 1 |
| #e2c873 | 1 | 1 |
| #f1dc9a | 1 | 1 |
| #e9cf78 | 1 | 1 |

18 distinct values; 6 appear on one page only.

#### Background colors

| Value | Count | Pages it appears on |
|---|---|---|
| #1a2540 | 164 | 22 |
| #1a2744 | 107 | 28 |
| #c8a94a | 90 | 28 |
| #1f2b4b | 64 | 5 |
| #131c31 | 33 | 12 |
| #243253 | 29 | 28 |
| oklab(0.660624 -0.00310251 -0.0549789 / 0.3) | 14 | 6 |
| #e4e8f1 | 13 | 6 |
| #94a3b8 | 12 | 1 |
| #ffffff | 9 | 2 |
| #f5f5f5 | 8 | 2 |
| oklab(0.744047 -0.00232133 0.119054 / 0.15) | 6 | 2 |
| oklab(0.295444 -0.00302759 -0.0606544 / 0.4) | 6 | 1 |
| oklab(0.744047 -0.00232133 0.119054 / 0.05) | 6 | 6 |
| oklab(0.744047 -0.00232133 0.119054 / 0.25) | 3 | 1 |
| oklab(0.999994 0.0000455678 0.0000200868 / 0.06) | 2 | 1 |
| #e5e3df | 2 | 2 |
| #e6e6e6 | 2 | 2 |
| #0b0e15 | 1 | 1 |
| #0d1322 @0.55 | 1 | 1 |

30 distinct values; 16 appear on one page only.

#### Border (width and color)

| Value | Count | Pages it appears on |
|---|---|---|
| 2px rgb(118, 134, 170) | 221 | 28 |
| 2px rgba(0, 0, 0, 0) | 74 | 28 |
| 3px rgb(200, 169, 74) | 31 | 28 |
| 2px rgb(131, 146, 181) | 29 | 12 |
| 2px oklab(0.999994 0.0000455677 0.0000200868 / 0.7) | 28 | 28 |
| 1px rgb(131, 146, 181) | 19 | 6 |
| 1px oklab(0.999994 0.0000455678 0.0000200868 / 0.72) | 4 | 1 |
| 2px rgb(200, 169, 74) | 3 | 1 |
| 2px rgb(168, 144, 64) | 3 | 2 |
| 1px rgb(168, 144, 64) | 2 | 1 |
| 2px rgb(26, 115, 232) | 2 | 2 |
| 1px rgba(255, 255, 255, 0.2) | 1 | 1 |
| 1px rgba(226, 200, 115, 0.45) | 1 | 1 |
| 1px rgba(255, 255, 255, 0.14) | 1 | 1 |
| 3px rgb(228, 232, 241) | 1 | 1 |

18 distinct values; 10 appear on one page only.

#### Corner radius

| Value | Count | Pages it appears on |
|---|---|---|
| 8px | 261 | 28 |
| 14px | 192 | 28 |
| 10px | 164 | 28 |
| 3.35544e+07px | 133 | 10 |
| 6px | 18 | 3 |
| 2px | 6 | 3 |
| 50% | 6 | 3 |
| 18px | 4 | 3 |
| 4px | 2 | 1 |

9 distinct values; 1 appear on one page only.

#### Shadows

| Value | Count | Pages it appears on |
|---|---|---|
| rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0 | 171 | 28 |
| rgba(0, 0, 0, 0.3) 0px 1px 4px -1px | 4 | 2 |
| rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgb(26, 37, 64) 0px 0p | 1 | 1 |

3 distinct values; 1 appear on one page only.

#### Padding (top and left)

| Value | Count | Pages it appears on |
|---|---|---|
| 16px | 334 | 28 |
| 6px | 216 | 28 |
| 12px | 202 | 20 |
| 8px | 164 | 28 |
| 24px | 126 | 27 |
| 20px | 81 | 16 |
| 32px | 64 | 28 |
| 10px | 64 | 13 |
| 14px | 44 | 28 |
| 2px | 29 | 5 |
| 42px | 28 | 28 |
| 40px | 24 | 18 |
| 4px | 18 | 11 |
| 18px | 6 | 1 |
| 22px | 5 | 1 |
| 48px | 5 | 4 |
| 44px | 4 | 1 |
| 7px | 3 | 1 |
| 65px | 1 | 1 |
| 11px | 1 | 1 |

22 distinct values; 8 appear on one page only.

#### Row gap in flex and grid boxes

| Value | Count | Pages it appears on |
|---|---|---|
| 8px | 746 | 28 |
| 4px | 313 | 28 |
| 6px | 164 | 28 |
| 12px | 101 | 28 |
| 16px | 83 | 11 |
| 10px | 64 | 28 |
| 20px | 28 | 28 |
| 36px | 28 | 28 |
| 2px | 18 | 2 |
| 32px | 10 | 9 |
| 24px | 7 | 5 |
| 40px | 4 | 4 |
| 48px | 2 | 2 |
| 14px | 1 | 1 |
| 28px | 1 | 1 |

15 distinct values; 2 appear on one page only.

## 390 wide, light


#### Type: size / weight

| Value | Count | Pages it appears on |
|---|---|---|
| 14px / 400 | 356 | 28 |
| 14px / 600 | 271 | 28 |
| 16px / 600 | 208 | 28 |
| 16px / 400 | 184 | 28 |
| 12px / 500 | 110 | 28 |
| 18px / 700 | 83 | 5 |
| 14px / 500 | 79 | 21 |
| 12px / 400 | 64 | 10 |
| 13px / 500 | 58 | 28 |
| 15px / 600 | 56 | 28 |
| 15.5px / 600 | 54 | 27 |
| 13px / 700 | 40 | 28 |
| 30px / 700 | 32 | 26 |
| 13px / 400 | 28 | 28 |
| 20px / 700 | 27 | 9 |
| 12px / 700 | 26 | 19 |
| 11.5px / 400 | 24 | 1 |
| 16px / 700 | 20 | 4 |
| 10px / 500 | 19 | 1 |
| 18px / 600 | 18 | 6 |
| 24px / 600 | 17 | 2 |
| 12px / 600 | 15 | 9 |
| 24px / 700 | 13 | 5 |
| 16px / 500 | 13 | 2 |
| 20px / 600 | 12 | 5 |
| 13.5px / 500 | 12 | 1 |
| 10px / 600 | 7 | 2 |
| 11px / 500 | 6 | 2 |
| 11px / 400 | 6 | 2 |
| 15px / 400 | 5 | 1 |

37 distinct values; 10 appear on one page only.

#### Font families

| Value | Count | Pages it appears on |
|---|---|---|
| Geist Variable | 1809 | 28 |
| Fraunces Variable | 68 | 28 |
| Roboto | 3 | 1 |

3 distinct values; 1 appear on one page only.

#### Line height (ratio to size)

| Value | Count | Pages it appears on |
|---|---|---|
| 1.5 | 685 | 28 |
| 1.43 | 573 | 28 |
| 1.2 | 142 | 28 |
| 1.33 | 123 | 19 |
| 1.63 | 89 | 23 |
| 1.56 | 86 | 8 |
| 1.45 | 56 | 28 |
| 1 | 42 | 8 |
| 1.4 | 34 | 14 |
| 1.38 | 29 | 3 |

15 distinct values; 5 appear on one page only.

#### Letter spacing

| Value | Count | Pages it appears on |
|---|---|---|
| -0.155px | 54 | 27 |
| -0.75px | 25 | 24 |
| 0.6px | 17 | 3 |
| 0.25px | 12 | 1 |
| 0.325px | 12 | 1 |
| -0.2px | 8 | 1 |
| 0.5px | 6 | 1 |
| 1.92px | 6 | 6 |
| -0.6px | 5 | 2 |
| 1.2px | 4 | 2 |

18 distinct values; 11 appear on one page only.

#### Text colors

| Value | Count | Pages it appears on |
|---|---|---|
| #1a2744 | 935 | 28 |
| #ffffff | 427 | 28 |
| #5b6478 | 318 | 24 |
| oklab(0.999994 0.0000455677 0.0000200868 / 0.8) | 78 | 28 |
| #866a1e | 33 | 1 |
| oklab(0.502987 -0.00228964 -0.0337275 / 0.5) | 28 | 1 |
| oklab(0.999994 0.0000455677 0.0000200868 / 0.6) | 24 | 21 |
| #f0d07a | 13 | 2 |
| oklab(0.999994 0.0000455677 0.0000200868 / 0.7) | 8 | 8 |
| #cfd6e4 | 5 | 1 |
| #000000 | 3 | 1 |
| oklab(0.999994 0.0000455678 0.0000200868 / 0.65) | 3 | 3 |
| #705718 | 2 | 2 |
| #e2c873 | 1 | 1 |
| #f1dc9a | 1 | 1 |
| #c8a94a | 1 | 1 |

16 distinct values; 7 appear on one page only.

#### Background colors

| Value | Count | Pages it appears on |
|---|---|---|
| #ffffff | 292 | 28 |
| #1a2744 | 121 | 28 |
| #c8a94a | 87 | 28 |
| #f7f8fa | 63 | 5 |
| #94a3b8 | 12 | 1 |
| oklab(0.744047 -0.00232133 0.119054 / 0.15) | 6 | 2 |
| oklab(0.978926 -0.000227749 -0.00283253 / 0.4) | 6 | 1 |
| #f5f5f5 | 4 | 1 |
| oklab(0.744047 -0.00232133 0.119054 / 0.25) | 3 | 1 |
| oklab(0.999994 0.0000455678 0.0000200868 / 0.06) | 2 | 1 |
| #0d1322 | 1 | 1 |
| #0d1322 @0.55 | 1 | 1 |
| #c8a94a @0.18 | 1 | 1 |
| #0d1322 @0.62 | 1 | 1 |
| oklab(0.999994 0.0000455678 0.0000200868 / 0.1) | 1 | 1 |
| oklch(0.704 0.04 256.788) | 1 | 1 |
| oklab(0.744047 -0.00232133 0.119054 / 0.05) | 1 | 1 |
| oklab(0.978926 -0.000227749 -0.00283253 / 0.2) | 1 | 1 |
| #f2efe6 | 1 | 1 |
| #e5e3df | 1 | 1 |

25 distinct values; 20 appear on one page only.

#### Border (width and color)

| Value | Count | Pages it appears on |
|---|---|---|
| 1px rgb(229, 231, 237) | 246 | 28 |
| 1px oklab(0.999994 0.0000455678 0.0000200868 / 0.15) | 143 | 28 |
| 1px rgba(0, 0, 0, 0) | 74 | 28 |
| 1px rgb(124, 132, 150) | 37 | 8 |
| 3px rgb(200, 169, 74) | 34 | 28 |
| 1px oklab(0.999994 0.0000455678 0.0000200868 / 0.75) | 28 | 28 |
| 1px oklab(0.999994 0.0000455677 0.0000200868 / 0.7) | 28 | 28 |
| 3px rgb(134, 106, 30) | 18 | 18 |
| 1px rgb(26, 39, 68) | 6 | 6 |
| 1px oklab(0.999994 0.0000455677 0.0000200868 / 0.6) | 4 | 1 |
| 1px oklab(0.744047 -0.00232133 0.119054 / 0.5) | 4 | 2 |
| 1px rgba(255, 255, 255, 0.2) | 1 | 1 |
| 1px rgba(226, 200, 115, 0.45) | 1 | 1 |
| 1px rgba(255, 255, 255, 0.14) | 1 | 1 |
| 3px rgb(26, 39, 68) | 1 | 1 |

22 distinct values; 12 appear on one page only.

#### Corner radius

| Value | Count | Pages it appears on |
|---|---|---|
| 8px | 233 | 28 |
| 10px | 191 | 28 |
| 14px | 186 | 28 |
| 3.35544e+07px | 152 | 14 |
| 6px | 15 | 3 |
| 2px | 5 | 2 |
| 50% | 5 | 2 |
| 18px | 4 | 3 |
| 4px | 2 | 1 |

9 distinct values; 1 appear on one page only.

#### Shadows

| Value | Count | Pages it appears on |
|---|---|---|
| rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0 | 149 | 28 |
| rgba(0, 0, 0, 0.3) 0px 1px 4px -1px | 2 | 1 |
| rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgb(255, 255, 255) 0px | 1 | 1 |

3 distinct values; 2 appear on one page only.

#### Padding (top and left)

| Value | Count | Pages it appears on |
|---|---|---|
| 16px | 488 | 28 |
| 12px | 252 | 28 |
| 8px | 137 | 28 |
| 24px | 120 | 28 |
| 20px | 80 | 17 |
| 14px | 49 | 8 |
| 6px | 44 | 9 |
| 10px | 35 | 8 |
| 32px | 30 | 22 |
| 2px | 27 | 5 |
| 40px | 17 | 16 |
| 4px | 10 | 5 |
| 18px | 7 | 1 |
| 28px | 5 | 1 |
| 48px | 5 | 4 |
| 7px | 3 | 1 |
| 11px | 1 | 1 |
| 17px | 1 | 1 |
| 36px | 1 | 1 |

19 distinct values; 6 appear on one page only.

#### Row gap in flex and grid boxes

| Value | Count | Pages it appears on |
|---|---|---|
| 8px | 193 | 28 |
| 12px | 186 | 28 |
| 6px | 129 | 28 |
| 4px | 118 | 8 |
| 3px | 112 | 28 |
| 16px | 79 | 12 |
| 10px | 37 | 28 |
| 2px | 18 | 2 |
| 32px | 9 | 9 |
| 24px | 6 | 4 |
| 14px | 4 | 1 |
| 20px | 2 | 2 |
| 40px | 2 | 2 |
| 28px | 1 | 1 |
| 48px | 1 | 1 |

15 distinct values; 3 appear on one page only.

## 390 wide, dark


#### Type: size / weight

| Value | Count | Pages it appears on |
|---|---|---|
| 14px / 400 | 356 | 28 |
| 14px / 600 | 271 | 28 |
| 16px / 600 | 208 | 28 |
| 16px / 400 | 184 | 28 |
| 12px / 500 | 110 | 28 |
| 18px / 700 | 83 | 5 |
| 14px / 500 | 79 | 21 |
| 12px / 400 | 64 | 10 |
| 13px / 500 | 58 | 28 |
| 15px / 600 | 56 | 28 |
| 15.5px / 600 | 54 | 27 |
| 13px / 700 | 40 | 28 |
| 30px / 700 | 32 | 26 |
| 13px / 400 | 28 | 28 |
| 20px / 700 | 27 | 9 |
| 12px / 700 | 26 | 19 |
| 11.5px / 400 | 24 | 1 |
| 16px / 700 | 20 | 4 |
| 10px / 500 | 19 | 1 |
| 18px / 600 | 18 | 6 |
| 24px / 600 | 17 | 2 |
| 12px / 600 | 15 | 9 |
| 24px / 700 | 13 | 5 |
| 16px / 500 | 13 | 2 |
| 20px / 600 | 12 | 5 |
| 13.5px / 500 | 12 | 1 |
| 10px / 600 | 7 | 2 |
| 11px / 500 | 6 | 2 |
| 11px / 400 | 6 | 2 |
| 15px / 400 | 5 | 1 |

37 distinct values; 10 appear on one page only.

#### Font families

| Value | Count | Pages it appears on |
|---|---|---|
| Geist Variable | 1809 | 28 |
| Fraunces Variable | 68 | 28 |
| Roboto | 3 | 1 |

3 distinct values; 1 appear on one page only.

#### Line height (ratio to size)

| Value | Count | Pages it appears on |
|---|---|---|
| 1.5 | 685 | 28 |
| 1.43 | 573 | 28 |
| 1.2 | 142 | 28 |
| 1.33 | 123 | 19 |
| 1.63 | 89 | 23 |
| 1.56 | 86 | 8 |
| 1.45 | 56 | 28 |
| 1 | 42 | 8 |
| 1.4 | 34 | 14 |
| 1.38 | 29 | 3 |

15 distinct values; 5 appear on one page only.

#### Letter spacing

| Value | Count | Pages it appears on |
|---|---|---|
| -0.155px | 54 | 27 |
| -0.75px | 25 | 24 |
| 0.6px | 17 | 3 |
| 0.25px | 12 | 1 |
| 0.325px | 12 | 1 |
| -0.2px | 8 | 1 |
| 0.5px | 6 | 1 |
| 1.92px | 6 | 6 |
| -0.6px | 5 | 2 |
| 1.2px | 4 | 2 |

18 distinct values; 11 appear on one page only.

#### Text colors

| Value | Count | Pages it appears on |
|---|---|---|
| #e4e8f1 | 768 | 28 |
| #ffffff | 417 | 28 |
| #a6b1c8 | 412 | 28 |
| oklab(0.999994 0.0000455677 0.0000200868 / 0.8) | 78 | 28 |
| #1a2744 | 74 | 28 |
| #d8bf6a | 34 | 2 |
| oklab(0.759241 -0.00293627 -0.0350983 / 0.7) | 28 | 1 |
| #c4ccdf | 27 | 21 |
| #f0d07a | 13 | 2 |
| #131c31 | 9 | 6 |
| oklab(0.999994 0.0000455677 0.0000200868 / 0.7) | 8 | 8 |
| #cfd6e4 | 5 | 1 |
| #000000 | 3 | 1 |
| #e2c873 | 1 | 1 |
| #f1dc9a | 1 | 1 |
| #c8a94a | 1 | 1 |
| #e9cf78 | 1 | 1 |

17 distinct values; 7 appear on one page only.

#### Background colors

| Value | Count | Pages it appears on |
|---|---|---|
| #1a2540 | 213 | 28 |
| #1a2744 | 106 | 28 |
| #c8a94a | 88 | 28 |
| #1f2b4b | 64 | 5 |
| #131c31 | 33 | 12 |
| #243253 | 29 | 28 |
| oklab(0.660624 -0.00310251 -0.0549789 / 0.3) | 14 | 6 |
| #e4e8f1 | 13 | 6 |
| #94a3b8 | 12 | 1 |
| oklab(0.744047 -0.00232133 0.119054 / 0.15) | 6 | 2 |
| oklab(0.295444 -0.00302759 -0.0606544 / 0.4) | 6 | 1 |
| #ffffff | 5 | 1 |
| #f5f5f5 | 4 | 1 |
| oklab(0.744047 -0.00232133 0.119054 / 0.25) | 3 | 1 |
| oklab(0.999994 0.0000455678 0.0000200868 / 0.06) | 2 | 1 |
| #0b0e15 | 1 | 1 |
| #0d1322 @0.55 | 1 | 1 |
| #c8a94a @0.18 | 1 | 1 |
| #0d1322 @0.62 | 1 | 1 |
| oklab(0.999994 0.0000455678 0.0000200868 / 0.1) | 1 | 1 |

30 distinct values; 21 appear on one page only.

#### Border (width and color)

| Value | Count | Pages it appears on |
|---|---|---|
| 2px rgb(118, 134, 170) | 377 | 28 |
| 2px rgba(0, 0, 0, 0) | 74 | 28 |
| 3px rgb(200, 169, 74) | 31 | 28 |
| 2px rgb(131, 146, 181) | 29 | 12 |
| 1px oklab(0.999994 0.0000455678 0.0000200868 / 0.75) | 28 | 28 |
| 2px oklab(0.999994 0.0000455677 0.0000200868 / 0.7) | 28 | 28 |
| 1px rgb(131, 146, 181) | 22 | 6 |
| 3px rgb(216, 191, 106) | 18 | 18 |
| 2px rgb(26, 39, 68) | 5 | 5 |
| 1px oklab(0.999994 0.0000455677 0.0000200868 / 0.6) | 4 | 1 |
| 2px rgb(200, 169, 74) | 3 | 1 |
| 2px rgb(168, 144, 64) | 3 | 2 |
| 1px rgb(168, 144, 64) | 2 | 1 |
| 1px rgba(255, 255, 255, 0.2) | 1 | 1 |
| 1px rgba(226, 200, 115, 0.45) | 1 | 1 |

22 distinct values; 12 appear on one page only.

#### Corner radius

| Value | Count | Pages it appears on |
|---|---|---|
| 8px | 233 | 28 |
| 10px | 191 | 28 |
| 14px | 186 | 28 |
| 3.35544e+07px | 152 | 14 |
| 6px | 15 | 3 |
| 2px | 5 | 2 |
| 50% | 5 | 2 |
| 18px | 4 | 3 |
| 4px | 2 | 1 |

9 distinct values; 1 appear on one page only.

#### Shadows

| Value | Count | Pages it appears on |
|---|---|---|
| rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0 | 149 | 28 |
| rgba(0, 0, 0, 0.3) 0px 1px 4px -1px | 2 | 1 |
| rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgb(26, 37, 64) 0px 0p | 1 | 1 |

3 distinct values; 2 appear on one page only.

#### Padding (top and left)

| Value | Count | Pages it appears on |
|---|---|---|
| 16px | 488 | 28 |
| 12px | 252 | 28 |
| 8px | 137 | 28 |
| 24px | 120 | 28 |
| 20px | 80 | 17 |
| 14px | 49 | 8 |
| 6px | 46 | 9 |
| 10px | 35 | 8 |
| 32px | 30 | 22 |
| 2px | 27 | 5 |
| 40px | 17 | 16 |
| 4px | 10 | 5 |
| 18px | 7 | 1 |
| 28px | 5 | 1 |
| 48px | 5 | 4 |
| 7px | 3 | 1 |
| 11px | 1 | 1 |
| 17px | 1 | 1 |
| 36px | 1 | 1 |

19 distinct values; 6 appear on one page only.

#### Row gap in flex and grid boxes

| Value | Count | Pages it appears on |
|---|---|---|
| 8px | 193 | 28 |
| 12px | 186 | 28 |
| 6px | 129 | 28 |
| 4px | 118 | 8 |
| 3px | 112 | 28 |
| 16px | 79 | 12 |
| 10px | 37 | 28 |
| 2px | 18 | 2 |
| 32px | 9 | 9 |
| 24px | 6 | 4 |
| 14px | 4 | 1 |
| 20px | 2 | 2 |
| 40px | 2 | 2 |
| 28px | 1 | 1 |
| 48px | 1 | 1 |

15 distinct values; 3 appear on one page only.