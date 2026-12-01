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

pub fn paint_overlay(
    window: HWND,
    frame: RECT,
    label: &str,
    dpi: i32,
    text_left_offset: i32,
) -> Result<()> {
    let size = SIZE {
        cx: frame.right - frame.left,
        cy: frame.bottom - frame.top,
    };
    let mask = render_reading(label, size, dpi, text_left_offset)?;
    let destination = POINT {
        x: frame.left,
        y: frame.top,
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

fn render_reading(label: &str, size: SIZE, dpi: i32, text_left_offset: i32) -> Result<TextMask> {
    let bounds = RECT {
        left: text_left_offset.max(0),
        top: 0,
        right: size.cx - (dpi / 96).max(1),
        bottom: size.cy,
    };
    if bounds.left >= bounds.right || size.cy <= 0 {
        return Err(E_FAIL.into());
    }
    let mut mask = TextMask::render(label, size, bounds, (14 * dpi + 48) / 96)?;
    let ink = if label.ends_with(" ⚠") {
        AMBER
    } else {
        WHITE
    };
    mask.premultiply(ink);
    Ok(mask)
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
                let mask = render_reading(label, size, dpi, left).unwrap();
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
