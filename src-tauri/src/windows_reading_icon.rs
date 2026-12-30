use std::{ffi::c_void, mem::size_of, ptr::NonNull, sync::OnceLock};
use windows::{
    core::{w, Owned, Result, PCWSTR},
    Win32::{
        Foundation::{COLORREF, E_FAIL, HWND, POINT, RECT, SIZE},
        Graphics::Gdi::*,
        UI::WindowsAndMessaging::{UpdateLayeredWindow, ULW_ALPHA},
    },
};

const WHITE: [u8; 3] = [248, 248, 248];
const AMBER: [u8; 3] = [255, 197, 105];
// A zero-alpha pixel lets clicks through a layered window. The faintest
// possible alpha lets the clear area over both slots share one hit target.
const HIT_SURFACE: [u8; 4] = [0, 0, 0, 1];

#[derive(Clone, Copy, PartialEq)]
pub enum Highlight {
    Idle,
    OnDark,
    OnLight,
}

#[derive(PartialEq)]
pub struct BadgeFrame {
    pub rect: RECT,
    pub label: String,
    pub dpi: i32,
    pub text_left: i32,
    pub highlight: Highlight,
}

pub fn paint_overlay(window: HWND, frame: &BadgeFrame) -> Result<()> {
    let size = SIZE {
        cx: frame.rect.right - frame.rect.left,
        cy: frame.rect.bottom - frame.rect.top,
    };
    let mask = render_reading(frame, size)?;
    let destination = POINT {
        x: frame.rect.left,
        y: frame.rect.top,
    };
    let blend = BLENDFUNCTION {
        BlendOp: AC_SRC_OVER as u8,
        BlendFlags: 0,
        AlphaFormat: AC_SRC_ALPHA as u8,
        SourceConstantAlpha: 255,
    };
    // Win32 layers use premultiplied BGRA, unlike the straight RGBA tray icon.
    unsafe {
        UpdateLayeredWindow(
            window,
            None,
            Some(&destination),
            Some(&size),
            Some(mask.dc),
            Some(&POINT::default()),
            COLORREF(0),
            Some(&blend),
            ULW_ALPHA,
        )
    }
}

fn render_reading(frame: &BadgeFrame, size: SIZE) -> Result<TextMask> {
    let bounds = RECT {
        left: frame.text_left.max(0),
        top: 0,
        right: size.cx - (frame.dpi / 96).max(1),
        bottom: size.cy,
    };
    if bounds.left >= bounds.right || size.cy <= 0 {
        return Err(E_FAIL.into());
    }
    let mut mask = TextMask::render(&frame.label, size, bounds, (14 * frame.dpi + 48) / 96)?;
    let ink = if frame.label.ends_with(" ⚠") {
        AMBER
    } else {
        WHITE
    };
    mask.premultiply(ink);
    if frame.highlight != Highlight::Idle {
        mask.highlight(size, frame.dpi, frame.highlight);
    }
    Ok(mask)
}

// One rounded rectangle spans both slots. Measure from pixel centers for a
// one-pixel antialiased edge, including at fractional display scales.
fn highlight_coverage(size: SIZE, scale: f32, x: i32, y: i32) -> f32 {
    let radius = 4.0 * scale;
    let dx = (x.min(size.cx - 1 - x) as f32 + 0.5) - 2.0 * scale;
    let dy = (y.min(size.cy - 1 - y) as f32 + 0.5) - 4.0 * scale;
    let corner_x = (radius - dx).max(0.0);
    let corner_y = (radius - dy).max(0.0);
    (radius + 0.5 - corner_x.hypot(corner_y)).clamp(0.0, 1.0)
}

struct TextMask {
    dc: HDC,
    previous: HGDIOBJ,
    _bitmap: Owned<HBITMAP>,
    pixels: NonNull<u8>,
    len: usize,
}

impl TextMask {
    fn render(label: &str, size: SIZE, bounds: RECT, max_height: i32) -> Result<Self> {
        let mask = Self::new(size)?;
        let mut text: Vec<u16> = label.encode_utf16().collect();
        unsafe {
            // Antialiased white text over black yields coverage with no background color.
            mask.pixels.as_ptr().write_bytes(0, mask.len);
            SetTextColor(mask.dc, COLORREF(0x00ffffff));
            SetBkMode(mask.dc, TRANSPARENT);
            if !(1..=max_height)
                .rev()
                .any(|height| paint_if_fits(mask.dc, &mut text, bounds, height))
                || !GdiFlush().as_bool()
            {
                return Err(E_FAIL.into());
            }
        }
        Ok(mask)
    }

    fn new(size: SIZE) -> Result<Self> {
        let (bitmap, pixels) = dib_section(size)?;
        unsafe {
            let dc = CreateCompatibleDC(None);
            if dc.is_invalid() {
                return Err(windows::core::Error::from_thread());
            }
            let previous = SelectObject(dc, (*bitmap).into());
            if previous.is_invalid() {
                let err = windows::core::Error::from_thread();
                let _ = DeleteDC(dc);
                return Err(err);
            }
            Ok(Self {
                dc,
                previous,
                _bitmap: bitmap,
                pixels,
                len: (size.cx * size.cy * 4) as usize,
            })
        }
    }

    fn premultiply(&mut self, ink: [u8; 3]) {
        let bgra = unsafe { std::slice::from_raw_parts_mut(self.pixels.as_ptr(), self.len) };
        for pixel in bgra.chunks_exact_mut(4) {
            let alpha = pixel[0];
            if alpha == 0 {
                pixel.copy_from_slice(&HIT_SURFACE);
            } else {
                let channel = |value| ((u16::from(value) * u16::from(alpha) + 127) / 255) as u8;
                pixel.copy_from_slice(&[channel(ink[2]), channel(ink[1]), channel(ink[0]), alpha]);
            }
        }
    }

    fn highlight(&mut self, size: SIZE, dpi: i32, highlight: Highlight) {
        let bgra = unsafe { std::slice::from_raw_parts_mut(self.pixels.as_ptr(), self.len) };
        let scale = dpi as f32 / 96.0;
        for (y, row) in bgra.chunks_exact_mut(size.cx as usize * 4).enumerate() {
            for (x, pixel) in row.chunks_exact_mut(4).enumerate() {
                // Composite behind the premultiplied text, leaving opaque ink intact.
                let coverage = highlight_coverage(size, scale, x as i32, y as i32);
                let alpha = (coverage * 0.08 * f32::from(255 - pixel[3])).round() as u8;
                if highlight == Highlight::OnDark {
                    for channel in &mut pixel[..3] {
                        *channel += alpha;
                    }
                }
                pixel[3] += alpha;
            }
        }
    }
}

impl Drop for TextMask {
    fn drop(&mut self) {
        unsafe {
            SelectObject(self.dc, self.previous);
            let _ = DeleteDC(self.dc);
        }
    }
}

fn dib_section(size: SIZE) -> Result<(Owned<HBITMAP>, NonNull<u8>)> {
    let description = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
            biSize: size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: size.cx,
            biHeight: -size.cy,
            biPlanes: 1,
            biBitCount: 32,
            biCompression: BI_RGB.0,
            ..Default::default()
        },
        ..Default::default()
    };
    let mut pixels: *mut c_void = std::ptr::null_mut();
    let bitmap = unsafe {
        Owned::new(CreateDIBSection(
            None,
            &description,
            DIB_RGB_COLORS,
            &mut pixels,
            None,
            0,
        )?)
    };
    Ok((bitmap, NonNull::new(pixels.cast()).ok_or(E_FAIL)?))
}

fn tray_font_family() -> PCWSTR {
    static LOADED: OnceLock<bool> = OnceLock::new();
    if *LOADED.get_or_init(|| {
        let font = include_bytes!("../assets/windows-tray/Inter-Regular.ttf");
        let mut faces = 0;
        // The font is private to this process and Windows unloads it on exit.
        let resource = unsafe {
            AddFontMemResourceEx(font.as_ptr().cast(), font.len() as u32, None, &mut faces)
        };
        if resource.is_invalid() {
            eprintln!("Could not load the Windows tray font, falling back to Segoe UI");
        }
        !resource.is_invalid()
    }) {
        w!(r"Inter")
    } else {
        w!(r"Segoe UI")
    }
}

unsafe fn reading_font(height: i32) -> Owned<HFONT> {
    Owned::new(CreateFontW(
        -height,
        0,
        0,
        0,
        FW_NORMAL.0 as i32,
        0,
        0,
        0,
        DEFAULT_CHARSET,
        OUT_DEFAULT_PRECIS,
        CLIP_DEFAULT_PRECIS,
        ANTIALIASED_QUALITY,
        0,
        tray_font_family(),
    ))
}

unsafe fn paint_if_fits(dc: HDC, text: &mut [u16], mut bounds: RECT, height: i32) -> bool {
    let font = reading_font(height);
    if font.is_invalid() {
        return false;
    }
    let previous = SelectObject(dc, (*font).into());
    if previous.is_invalid() {
        return false;
    }
    let mut measured = SIZE::default();
    let painted = GetTextExtentPoint32W(dc, text, &mut measured).as_bool()
        && measured.cx <= bounds.right - bounds.left
        && measured.cy <= bounds.bottom - bounds.top
        && DrawTextW(
            dc,
            text,
            &mut bounds,
            DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_NOPREFIX,
        ) > 0;
    SelectObject(dc, previous);
    painted
}

#[cfg(test)]
mod tests {
    use super::*;

    fn reading(label: &str, size: SIZE, dpi: i32, highlight: Highlight) -> TextMask {
        let frame = BadgeFrame {
            rect: RECT {
                right: size.cx,
                bottom: size.cy,
                ..Default::default()
            },
            label: label.to_owned(),
            dpi,
            text_left: 22 * dpi / 96,
            highlight,
        };
        render_reading(&frame, size).unwrap()
    }

    #[test]
    fn hover_highlights_both_slots_together_and_keeps_the_margin_clear() {
        for dpi in [96, 120, 144, 192] {
            let size = SIZE {
                cx: 64 * dpi / 96,
                cy: 48 * dpi / 96,
            };
            for theme in [Highlight::OnDark, Highlight::OnLight] {
                let mask = reading("85%", size, dpi, theme);
                let pixels = unsafe { std::slice::from_raw_parts(mask.pixels.as_ptr(), mask.len) };
                let at = |x: i32, y: i32| {
                    let start = ((y * dpi / 96 * size.cx + x * dpi / 96) * 4) as usize;
                    &pixels[start..start + 4]
                };
                let fill = at(16, 12);
                assert!((10..40).contains(&fill[3]));
                assert_eq!(fill[0] > 0, theme == Highlight::OnDark);
                for x in 16..56 {
                    assert_eq!(at(x, 12), fill, "seam at x={x} at {dpi} DPI");
                }
                for (x, y) in [(0, 24), (63, 24), (32, 2), (32, 46), (2, 4)] {
                    assert_eq!(at(x, y), HIT_SURFACE);
                }
            }
        }
    }

    #[test]
    fn percentage_selects_the_bundled_inter_face() {
        let mask = TextMask::new(SIZE { cx: 64, cy: 48 }).unwrap();
        unsafe {
            let font = reading_font(14);
            assert!(!font.is_invalid());
            let previous = SelectObject(mask.dc, (*font).into());
            assert!(!previous.is_invalid());
            let mut name = [0; 32];
            let count = GetTextFaceW(mask.dc, Some(&mut name));
            SelectObject(mask.dc, previous);
            assert!(count > 0);
            let end = name.iter().position(|&unit| unit == 0).unwrap();
            assert_eq!(String::from_utf16_lossy(&name[..end]), "Inter");
        }
    }

    #[test]
    fn percentage_renders_to_the_right_of_one_clear_hit_surface() {
        for (dpi, size, left) in [
            (96, SIZE { cx: 72, cy: 28 }, 22),
            (144, SIZE { cx: 108, cy: 42 }, 33),
        ] {
            for label in ["0%", "85%", "100%", "~100%", "9% ⚠"] {
                let mask = reading(label, size, dpi, Highlight::Idle);
                let pixels = unsafe { std::slice::from_raw_parts(mask.pixels.as_ptr(), mask.len) };
                let mut has_text = false;
                let mut has_antialias = false;
                for row in pixels.chunks_exact(size.cx as usize * 4) {
                    for (x, pixel) in row.chunks_exact(4).enumerate() {
                        assert!(
                            pixel[3] > 0,
                            "{label} at {dpi} DPI leaves a click-through hole"
                        );
                        if x < left as usize {
                            assert_eq!(pixel, HIT_SURFACE, "{label} overlaps the provider");
                        } else {
                            has_text |= pixel[3] > 200;
                            has_antialias |= (2..255).contains(&pixel[3]);
                        }
                    }
                }
                assert!(has_text && has_antialias, "{label} has no antialiased ink");
            }
        }
    }
}
